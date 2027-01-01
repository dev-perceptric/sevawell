"""Signing in with Google: the standard OpenID Connect flow, with a code that works once."""

import base64
import hashlib
import json
import logging
import secrets
import time
from typing import Optional
from urllib.parse import urlencode

import httpx2 as httpx
from fastapi import APIRouter, Request
from fastapi.responses import RedirectResponse

from web.server.settings import Settings
from web.server.store import Refused, Store

log = logging.getLogger("sevawell.google")
COOKIE = "sevawell_google"
PATH = "/api/google"
# Google vouches for an address only when it runs the mailbox itself. Anything else may have changed hands.
_RUN_BY_GOOGLE = ("@gmail.com", "@googlemail.com")


def _claims(token: str) -> dict:
    # It came straight from Google over HTTPS, so its signature needs no second check (OpenID Connect 3.1.3.7).
    body = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))


def google(settings: Settings, store: Optional[Store], sign_in) -> APIRouter:
    router = APIRouter()
    on = bool(store and settings.google_on)

    def own_address(request: Request) -> str:
        base = f"https://{settings.app_domain}" if settings.app_domain else str(request.base_url).rstrip("/")
        return f"{base}{PATH}/callback"

    def back(popup: bool, problem: str = "") -> RedirectResponse:
        query = f"?problem={problem}" if problem else ""
        if popup:
            target = f"/signed-in.html{query}"
        else:
            target = f"{'/' if settings.app_domain else '/app/'}{query}"
        response = RedirectResponse(target, 303)
        response.delete_cookie(COOKIE, path=PATH)
        return response

    @router.get(f"{PATH}/start")
    def start(request: Request, popup: bool = False, email: str = "") -> RedirectResponse:
        if not on:
            return back(popup, "off")
        state, nonce, verifier = (secrets.token_urlsafe(32) for _ in range(3))
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        response = RedirectResponse(f"{settings.google_url}?" + urlencode({
            "client_id": settings.google_id, "redirect_uri": own_address(request), "response_type": "code",
            "scope": "openid email profile", "state": state, "nonce": nonce,
            "code_challenge": challenge, "code_challenge_method": "S256",
            **({"login_hint": email[:254]} if email else {"prompt": "select_account"}),
        }), 303)
        # Lax and not Strict, because the browser comes back here from Google's website.
        response.set_cookie(COOKIE, f"{state}.{nonce}.{verifier}.{int(popup)}", max_age=600, path=PATH,
                            httponly=True, samesite="lax", secure=request.url.scheme == "https")
        return response

    async def identity(code: str, nonce: str, verifier: str, request: Request) -> dict:
        async with httpx.AsyncClient(timeout=15) as http:
            answer = await http.post(settings.google_token_url, data={
                "client_id": settings.google_id, "client_secret": settings.google_secret, "code": code,
                "code_verifier": verifier, "grant_type": "authorization_code", "redirect_uri": own_address(request)})
        if answer.status_code != 200:
            raise ValueError(f"Google answered {answer.status_code}")
        found = _claims(answer.json()["id_token"])
        if (found.get("iss") not in ("https://accounts.google.com", "accounts.google.com")
                or found.get("aud") != settings.google_id or found.get("exp", 0) < time.time()
                or not secrets.compare_digest(str(found.get("nonce")), nonce)):
            raise ValueError("Google's answer was meant for somebody else")
        return found

    @router.get(f"{PATH}/callback")
    async def callback(request: Request, state: str = "", code: str = "") -> RedirectResponse:
        parts = request.cookies.get(COOKIE, "").split(".")
        popup = parts[-1] == "1"
        if not on:
            return back(popup, "off")
        if len(parts) != 4 or not secrets.compare_digest(state.encode(), parts[0].encode()):
            return back(popup, "expired")
        if not code:
            return back(popup, "cancelled")
        try:
            found = await identity(code, parts[1], parts[2], request)
            email = str(found["email"])
            if found.get("email_verified") is not True:
                return back(popup, "unverified")
            sure = email.lower().endswith(_RUN_BY_GOOGLE) or bool(found.get("hd"))
            user = store.google_user(str(found["sub"]), email, str(found.get("name") or email.partition("@")[0])[:100],
                                     owns_email=sure)
        except Refused as error:
            return back(popup, str(error))
        except (ValueError, KeyError, IndexError, httpx.HTTPError) as error:
            log.error("Google sign-in failed: %s", type(error).__name__)
            return back(popup, "failed")
        response = back(popup)
        sign_in(user, request, response)
        return response

    return router
