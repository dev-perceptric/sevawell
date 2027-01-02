"""Lets a browser open one live transcription with AssemblyAI.

The sound goes straight from the browser to AssemblyAI, so the browser gets a
token that works for a minute and for live transcription only, never the key.
"""

from urllib.parse import urlencode

import httpx2 as httpx

from web.server.settings import LIVE_MODEL, Settings
from web.server.speech import SpeechError, check_response

SAMPLE_RATE = 16000
LONGEST_SESSION = 2 * 60 * 60
_NOT_NEEDED = ("tts", "speech_to_speech", "llm_gateway", "sync", "dictation")


async def open_live(settings: Settings) -> dict:
    try:
        async with httpx.AsyncClient(timeout=20) as http:
            response = await http.post(
                f"{settings.assemblyai_token_url}/v1/token",
                headers={"authorization": settings.assemblyai_key},
                json={
                    "product": "streaming",
                    "expires_in_seconds": 60,
                    "max_session_duration_seconds": LONGEST_SESSION,
                    "access": {product: {"enabled": False} for product in _NOT_NEEDED},
                },
            )
        # This address answers 404 to a key it does not know.
        if response.status_code == 404:
            raise SpeechError("The transcription account was refused. Check the AssemblyAI key.", service=True)
        made = check_response(response)
    except httpx.HTTPError as error:
        raise SpeechError("The transcription service could not be reached.", service=True) from error
    query = urlencode({
        "speech_model": LIVE_MODEL,
        "sample_rate": SAMPLE_RATE,
        "speaker_labels": "true",
        "domain": "medical-v1",
        "token": made["token"],
    })
    return {"url": f"{settings.assemblyai_live_url}/v3/ws?{query}", "sample_rate": SAMPLE_RATE}
