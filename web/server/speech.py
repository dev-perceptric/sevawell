"""Speech to text with speaker labels, through AssemblyAI's REST API."""

import asyncio
import logging
from typing import AsyncIterator, BinaryIO, Callable

import httpx2 as httpx

from web.server.settings import SPEECH_MODEL, Settings

log = logging.getLogger("sevawell.speech")
_CHUNK = 1024 * 1024
_GIVE_UP_AFTER = 45 * 60


class SpeechError(Exception):
    """Carries a message that is safe to show to the person using the app."""

    def __init__(self, message: str, service: bool = False) -> None:
        super().__init__(message)
        self.service = service  # AssemblyAI or our account there is the problem, and not this one recording.


async def _read(audio: BinaryIO) -> AsyncIterator[bytes]:
    while chunk := await asyncio.to_thread(audio.read, _CHUNK):
        yield chunk


def check_response(response: httpx.Response) -> dict:
    if response.status_code in (401, 403):
        raise SpeechError("The transcription account was refused. Check the AssemblyAI key.", service=True)
    if response.status_code in (402, 429):
        raise SpeechError("The transcription account is over its limit. Try again later.", service=True)
    if response.status_code >= 400:
        raise SpeechError("The transcription service could not take this recording.", service=response.status_code >= 500)
    return response.json()


def to_turns(transcript: dict) -> list[dict]:
    turns = [
        {"speaker": str(u.get("speaker") or "A"), "text": u["text"].strip(), "start": (u.get("start") or 0) / 1000}
        for u in transcript.get("utterances") or []
        if (u.get("text") or "").strip()
    ]
    if not turns and (transcript.get("text") or "").strip():
        turns = [{"speaker": "A", "text": transcript["text"].strip(), "start": 0}]
    return turns


async def transcribe(audio: BinaryIO, settings: Settings, left_over: Callable[[], None] = lambda: None) -> list[dict]:
    """Transcribe, then delete the recording and transcript from AssemblyAI."""
    timeout = httpx.Timeout(60, write=300, read=300)
    async with httpx.AsyncClient(
        base_url=settings.assemblyai_url,
        headers={"authorization": settings.assemblyai_key},
        timeout=timeout,
    ) as http:
        try:
            uploaded = check_response(await http.post(
                "/v2/upload", content=_read(audio),
                headers={"content-type": "application/octet-stream"},
            ))
            job = check_response(await http.post("/v2/transcript", json={
                "audio_url": uploaded["upload_url"],
                "speech_models": [SPEECH_MODEL],
                "speaker_labels": True,
                "language_detection": True,
                "domain": "medical-v1",
            }))
        except httpx.HTTPError as error:
            raise SpeechError("The transcription service could not be reached.", service=True) from error
        try:
            return await _wait(http, job, settings.poll_seconds)
        finally:
            if not await _delete(http, job["id"]):
                left_over()


async def _wait(http: httpx.AsyncClient, job: dict, poll_seconds: float) -> list[dict]:
    path = f"/v2/transcript/{job['id']}"
    waited, misses = 0.0, 0
    while waited < _GIVE_UP_AFTER:
        await asyncio.sleep(poll_seconds)
        waited += poll_seconds
        try:
            job = check_response(await http.get(path))
            misses = 0
        except (httpx.HTTPError, SpeechError) as error:
            misses += 1
            if misses >= 5:
                raise SpeechError("Lost contact with the transcription service.", service=True) from error
            continue
        if job["status"] == "completed":
            turns = to_turns(job)
            if not turns:
                raise SpeechError("No speech was found in this recording.")
            return turns
        if job["status"] == "error":
            raise SpeechError("The recording could not be transcribed. It may be silent or damaged.")
    raise SpeechError("Transcription took too long and was stopped.", service=True)


async def _delete(http: httpx.AsyncClient, job_id: str) -> bool:
    for attempt in range(3):
        try:
            if (await http.delete(f"/v2/transcript/{job_id}")).status_code < 400:
                return True
        except httpx.HTTPError:
            pass
        await asyncio.sleep(attempt)
    log.error("Could not delete transcript %s from AssemblyAI; delete it in their dashboard", job_id)
    return False
