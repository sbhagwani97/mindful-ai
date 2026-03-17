from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from backend.config_util.config_util import Config
import os

from together import Together
import time

class LLMService:
    def __init__(self):
        self.api_key = Config.get_together_api_key()
        if not self.api_key:
            raise ValueError("TOGETHER_API_KEY not found in environment variables")
        
        # TogetherAI provides an OpenAI-compatible endpoint for text
        self.llm = ChatOpenAI(
            base_url="https://api.together.xyz/v1",
            api_key=self.api_key,
            model="moonshotai/Kimi-K2.5",
            temperature=0.7
        )
        
        # Native Together client for audio
        self.together_client = Together(api_key=self.api_key)

    async def generate_meditation(self, mood: str):
        prompt = ChatPromptTemplate.from_template(
            "You are a mindfulness guide. A user is feeling {mood}. "
            "Generate a short (200-300 words) personalized meditation script "
            "to help them find peace and balance. Use a gentle, soothing tone."
        )
        chain = prompt | self.llm
        response = await chain.ainvoke({"mood": mood})
        return response.content

    def generate_audio(self, text: str) -> str:
        """Generates audio for the given text and returns the filename"""
        try:
            # Create audio directory if it doesn't exist
            import os
            os.makedirs("audio", exist_ok=True)
            
            response = self.together_client.audio.speech.create(
                model="canopylabs/orpheus-3b-0.1-ft",
                voice="zoe",
                input=text
            )
            
            filename = f"meditation_{int(time.time())}.wav"
            filepath = os.path.join("audio", filename)
            response.write_to_file(filepath)
            
            return f"/audio/{filename}"
        except Exception as e:
            print(f"Error generating audio: {e}")
            return None

    async def generate_reflection(self, thoughts: str):
        prompt = ChatPromptTemplate.from_template(
            "You are a mindful reflection assistant. A user has shared these thoughts: '{thoughts}'. "
            "Provide a short, compassionate response that helps them identify a 'silver lining' "
            "or a perspective that encourages growth. Be encouraging and non-judgmental."
        )
        chain = prompt | self.llm
        response = await chain.ainvoke({"thoughts": thoughts})
        return response.content
