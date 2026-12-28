"""Tries each connected AI account once: python -m web.server.check_ai

Sends no session content. Prints one line per account: ok, refused or problem,
the setting it is about, and what to tell the owner. install.sh reads the first two.
"""

import asyncio

import anthropic
import httpx2 as httpx

from web.server.settings import Settings, from_env

Result = tuple[str, str, str]


async def check_claude(settings: Settings) -> Result:
    name = "ANTHROPIC_API_KEY"
    try:
        async with anthropic.AsyncAnthropic(api_key=settings.anthropic_key, max_retries=1, timeout=60) as client:
            await client.messages.create(
                model=settings.claude_model, max_tokens=2000, output_config={"effort": "low"},
                messages=[{"role": "user", "content": "Reply with the word ready."}])
    except anthropic.AuthenticationError:
        return "refused", name, "Anthropic did not accept the key"
    except anthropic.APIStatusError as error:
        # For example no credit left, or a model this account cannot use yet.
        body = error.body if isinstance(error.body, dict) else {}
        said = (body.get("error") or {}).get("message") or f"error {error.status_code}"
        return "problem", name, f"Anthropic knows the key but said: {' '.join(str(said).split())[:300]}"
    except anthropic.APIError:
        return "problem", name, "Anthropic could not be reached"
    return "ok", name, "Anthropic works. Notes can be written"


async def check_speech(settings: Settings) -> Result:
    name = "ASSEMBLYAI_API_KEY"
    try:
        async with httpx.AsyncClient(timeout=30) as http:
            response = await http.get(f"{settings.assemblyai_url}/v2/transcript?limit=1",
                                      headers={"authorization": settings.assemblyai_key})
    except httpx.HTTPError:
        return "problem", name, "AssemblyAI could not be reached"
    if response.status_code in (401, 403):
        return "refused", name, "AssemblyAI did not accept the key"
    if response.status_code >= 400:
        return "problem", name, f"AssemblyAI knows the key but answered with error {response.status_code}"
    return "ok", name, "AssemblyAI accepts the key. A test recording will show whether it has credit"


async def check(settings: Settings) -> list[Result]:
    checks = []
    if settings.notes_live:
        checks.append(check_claude(settings))
    if settings.speech_live:
        checks.append(check_speech(settings))
    return list(await asyncio.gather(*checks))


if __name__ == "__main__":
    for result in asyncio.run(check(from_env())):
        print(*result)
