from langchain_groq import ChatGroq
from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv
load_dotenv()

groq_llm=ChatGroq(model="openai/gpt-oss-20b")
gemini_llm=ChatGoogleGenerativeAI(model="gemini-3.8-flash")