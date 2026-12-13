
from dotenv import load_dotenv
import os

from langchain_typesafe import TypeSafeClassifier, Noul
from ai_server.schema.states import NOVAState

load_dotenv()

decision_model = TypeSafeClassifier(
    model="~typesafe/jev-latest",
    api_key=os.getenv("OPENROUTER_API_KEY"),
    base_url="https://openrouter.ai/api",
)
