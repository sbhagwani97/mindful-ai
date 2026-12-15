"""Async OpenAI client for streaming meditation, multi-turn reflection, and TTS audio."""

from collections.abc import AsyncIterator
from pathlib import Path
import uuid

from openai import AsyncOpenAI

from config import get_settings

PLACEHOLDER_KEYS = {"", "your_openai_api_key_here", "your-openai-api-key"}

# Private mapping from Mindful AI voice personas to underlying speech synthesis voices.
_PROVIDER_VOICE_MAP: dict[str, str] = {
    "cedar": "sage",
    "claire": "nova",
    "solstice": "coral",
    "haven": "alloy",
    "meadow": "echo",
    "lumen": "shimmer",
    "sage": "sage",
    "nova": "nova",
    "coral": "coral",
    "alloy": "alloy",
    "echo": "echo",
    "shimmer": "shimmer",
}


class OpenAINotConfiguredError(RuntimeError):
    """Raised when AI credentials are missing or still a placeholder."""


class OpenAIService:
    """Thin async wrapper around OpenAI chat completions and speech synthesis."""

    def __init__(self) -> None:
        self.settings = get_settings()
        key = (self.settings.openai_api_key or "").strip()
        if key in PLACEHOLDER_KEYS:
            raise OpenAINotConfiguredError(
                "Guided AI sessions are temporarily unavailable. Please try again shortly."
            )
        self.client = AsyncOpenAI(api_key=key)

    async def stream_meditation(
        self,
        mood: str,
        focus_note: str,
        duration_min: int,
    ) -> AsyncIterator[str]:
        """Yield meditation script chunks tailored to mood and duration."""
        target_words = max(140, min(850, duration_min * 75))
        note_clause = f" Additional context from the listener: {focus_note.strip()}." if focus_note.strip() else ""
        system_prompt = (
            "You are a calm, grounded mindfulness teacher. Write a spoken-word guided meditation script "
            "with gentle pacing, breath cues, and natural pauses. "
            "Output plain prose paragraphs only — no markdown headings, no bullet points, no asterisks, "
            "no stage directions in brackets. Write so it sounds soothing when read aloud."
        )
        user_prompt = (
            f"The listener is feeling {mood.strip()}.{note_clause} "
            f"Write a {duration_min}-minute guided meditation (~{target_words} words)."
        )

        kwargs: dict = {
            "model": self.settings.openai_chat_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.7,
            "stream": True,
        }
        if self.settings.openai_chat_model.startswith(("gpt-6", "gpt-5")):
            kwargs["reasoning_effort"] = "none"

        stream = await self.client.chat.completions.create(**kwargs)
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content

    async def stream_reflection(
        self,
        messages: list[dict[str, str]],
        mood: str,
    ) -> AsyncIterator[str]:
        """Yield a warm, grounded reflection response in a multi-turn conversation."""
        system_prompt = (
            "You are Mindful AI, a thoughtful mindfulness and reflection companion. "
            "Respond with warmth, clarity, and non-judgmental curiosity. "
            "Do not give medical or clinical diagnoses, and avoid clichés. "
            "Keep replies concise (100-170 words) in plain paragraphs, acknowledge what the user shared, "
            "offer one grounded reframe, and close with a single gentle reflective question. "
            f"Current mood context: {mood.strip()}."
        )

        api_messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
        for item in messages[-12:]:
            role = item.get("role", "user")
            if role in ("user", "assistant") and item.get("content"):
                api_messages.append({"role": role, "content": item["content"]})

        kwargs: dict = {
            "model": self.settings.openai_chat_model,
            "messages": api_messages,
            "temperature": 0.7,
            "stream": True,
        }
        if self.settings.openai_chat_model.startswith(("gpt-6", "gpt-5")):
            kwargs["reasoning_effort"] = "none"

        stream = await self.client.chat.completions.create(**kwargs)
        async for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content

    async def generate_tts_bytes(
        self,
        *,
        text: str,
        voice: str,
    ) -> bytes:
        """Synthesize MP3 audio bytes via OpenAI TTS."""
        # OpenAI TTS input limit is 4096 characters.
        trimmed_text = text.strip()[:4096]
        provider_voice = _PROVIDER_VOICE_MAP.get(voice.strip().lower(), "sage")
        tts_kwargs: dict = {
            "model": self.settings.openai_tts_model,
            "voice": provider_voice,
            "input": trimmed_text,
            "response_format": "mp3",
        }
        if self.settings.openai_tts_model.startswith("gpt-4o-mini-tts"):
            tts_kwargs["instructions"] = (
                "Speak slowly, softly, and warmly like a calm mindfulness guide, "
                "with gentle pauses between sentences."
            )

        response = await self.client.audio.speech.create(**tts_kwargs)
        return response.read()

    async def generate_tts_mp3(
        self,
        text: str,
        voice: str,
        audio_dir: Path,
    ) -> str:
        """Synthesize MP3 audio via OpenAI TTS and return the generated basename."""
        audio_dir.mkdir(parents=True, exist_ok=True)
        filename = f"{uuid.uuid4().hex}.mp3"
        destination = (audio_dir / filename).resolve()

        audio_bytes = await self.generate_tts_bytes(text=text, voice=voice)
        destination.write_bytes(audio_bytes)
        return filename
