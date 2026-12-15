"""Async OpenAI client for streaming meditation, multi-turn reflection, and TTS audio."""

import asyncio
from collections.abc import AsyncIterator
from pathlib import Path
import uuid

from openai import AsyncOpenAI

from config import get_settings
from services.audio_spacing import (
    assemble_paced_meditation_mp3,
    split_cue_into_breath_phrases,
)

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
        """Yield spaced one-line meditation cues tailored to mood and duration."""
        total_cues = max(3, min(duration_min, 9))
        middle_cues = total_cues - 2
        note_clause = f" Context: {focus_note.strip()}." if focus_note.strip() else ""
        system_prompt = (
            "You are a gentle mindfulness guide who honors quiet stillness rather than talking constantly. "
            "Write a guided meditation made strictly of brief, standalone one-line spoken prompts separated by a blank line. "
            "Follow this exact structure: "
            "1 opening line welcoming stillness; "
            f"{middle_cues} gentle middle check-in one-liners meant to be spoken at least 1 minute apart in silence; "
            "and 1 peaceful closing line. "
            f"Output EXACTLY {total_cues} short lines total (one calm sentence of 8-15 words per line, separated by blank lines). "
            "Each line must guide only ONE gentle awareness or breath movement—never cram multiple inhale/exhale cycles into a single line. "
            "Do NOT write paragraphs, headings, bullets, numbers, timestamps, or stage directions."
        )
        user_prompt = (
            f"The listener is feeling {mood.strip()}.{note_clause} "
            f"Create {total_cues} spaced one-line mindfulness cues for a {duration_min}-minute quiet session."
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
            "speed": 0.85,
        }
        if self.settings.openai_tts_model.startswith("gpt-4o-mini-tts"):
            tts_kwargs["instructions"] = (
                "Speak very slowly, softly, and warmly like a gentle mindfulness guide. "
                "Keep an unhurried, peaceful pace with calm breath around every phrase."
            )

        response = await self.client.audio.speech.create(**tts_kwargs)
        return response.read()

    async def generate_meditation_audio_bytes(
        self,
        *,
        text: str,
        voice: str,
        duration_seconds: int,
    ) -> bytes:
        """Synthesize spoken cues with intra-cue breath pauses and quiet stillness across the session."""
        cues = [line.strip() for line in text.splitlines() if line.strip()]
        if not cues:
            return await self.generate_tts_bytes(text=text, voice=voice)

        phrase_groups = [
            phrases
            for cue in cues
            if (phrases := split_cue_into_breath_phrases(cue))
        ]
        if not phrase_groups:
            return await self.generate_tts_bytes(text=text, voice=voice)

        semaphore = asyncio.Semaphore(6)

        async def _synthesize_phrase(phrase_text: str) -> bytes:
            async with semaphore:
                return await self.generate_tts_bytes(text=phrase_text, voice=voice)

        flat_tasks = [
            _synthesize_phrase(phrase_text)
            for group in phrase_groups
            for phrase_text, _pause_sec in group
        ]
        flat_clips = list(await asyncio.gather(*flat_tasks))

        synthesized_groups: list[list[tuple[bytes, float]]] = []
        cursor = 0
        for group in phrase_groups:
            group_items: list[tuple[bytes, float]] = []
            for _phrase_text, pause_sec in group:
                group_items.append((flat_clips[cursor], pause_sec))
                cursor += 1
            synthesized_groups.append(group_items)

        return assemble_paced_meditation_mp3(
            cue_groups=synthesized_groups,
            target_duration_seconds=max(60, duration_seconds),
        )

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
