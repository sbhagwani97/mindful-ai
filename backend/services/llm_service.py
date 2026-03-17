from langchain_openai import ChatOpenAI
from langchain.prompts import ChatPromptTemplate
from backend.config_util.config_util import Config
import os

class LLMService:
    def __init__(self):
        api_key = Config.get_together_api_key()
        if not api_key:
            raise ValueError("TOGETHER_API_KEY not found in environment variables")
        
        # TogetherAI provides an OpenAI-compatible endpoint
        self.llm = ChatOpenAI(
            base_url="https://api.together.xyz/v1",
            api_key=api_key,
            model="meta-llama/Llama-3-70b-chat-hf",
            temperature=0.7
        )

    async def generate_meditation(self, mood: str):
        prompt = ChatPromptTemplate.from_template(
            "You are a mindfulness guide. A user is feeling {mood}. "
            "Generate a short (200-300 words) personalized meditation script "
            "to help them find peace and balance. Use a gentle, soothing tone."
        )
        chain = prompt | self.llm
        response = await chain.ainvoke({"mood": mood})
        return response.content

    async def generate_reflection(self, thoughts: str):
        prompt = ChatPromptTemplate.from_template(
            "You are a mindful reflection assistant. A user has shared these thoughts: '{thoughts}'. "
            "Provide a short, compassionate response that helps them identify a 'silver lining' "
            "or a perspective that encourages growth. Be encouraging and non-judgmental."
        )
        chain = prompt | self.llm
        response = await chain.ainvoke({"thoughts": thoughts})
        return response.content
