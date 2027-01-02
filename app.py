
import os
import streamlit as st
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv()

st.set_page_config(
    page_title="FluenBee - Audio English Coach",
    page_icon="🎧",
    layout="wide"
)

st.title("🎧 FluenBee")
st.subheader("Your Personal Audio English Coach")

st.write(
    "Upload a conversation and discover how native "
    "English speakers communicate naturally."
)

api_key = os.getenv("OPENAI_API_KEY")

if not api_key:
    st.error(
        "OpenAI API key not found. "
        "Please create your .env file."
    )
    st.stop()

client = OpenAI(api_key=api_key)

st.sidebar.header("Learning Settings")

language = st.sidebar.selectbox(
    "Explanation language",
    ["Vietnamese", "English"]
)

accent = st.sidebar.selectbox(
    "English accent",
    ["Australian", "General English", "British", "American"]
)

st.divider()

audio_file = st.file_uploader(
    "Upload your audio recording",
    type=["mp3", "wav", "m4a", "mp4", "mpeg", "mpga", "ogg", "webm"]
)

if audio_file:
    st.audio(audio_file)

    if audio_file.size > 25 * 1024 * 1024:
        st.error("Audio file must be 25 MB or smaller.")
        st.stop()

    if st.button("🚀 Transcribe & Analyse", type="primary"):

        try:
            with st.spinner("Listening to your conversation..."):

                transcript_result = client.audio.transcriptions.create(
                    model="gpt-transcribe",
                    file=(
                        audio_file.name,
                        audio_file.getvalue()
                    )
                )

                transcript = transcript_result.text

            st.success("Transcription completed!")

            st.header("📝 Full Transcript")
            st.text_area(
                "Your conversation",
                transcript,
                height=250
            )

            st.download_button(
                "Download Transcript",
                transcript,
                file_name="speaky_transcript.txt"
            )

            with st.spinner("Analysing your English..."):

                explanation_language = (
                    "Vietnamese" if language == "Vietnamese"
                    else "English"
                )

                instructions = f"""
You are FluenBee, an expert English conversation coach.

Analyse the following spoken English conversation.

Learner explanation language: {explanation_language}
Target accent: {accent}

Focus on:
1. Natural conversational expressions.
2. Slang, idioms and phrasal verbs.
3. Useful collocations and vocabulary.
4. Grammar mistakes and better alternatives.
5. Speaker intention, emotion, humour and tone.
6. How an Australian native speaker might naturally
   express the same idea.

For each useful expression:
- Show the original expression.
- Explain its meaning.
- Give a natural example.
- Explain when it is appropriate to use.

Be practical, friendly and clear.
Avoid overly academic explanations.
Do not invent expressions that are not supported
by the transcript.

Use Markdown headings and tables where useful.
"""

                response = client.responses.create(
                    model="gpt-6.2-sol",
                    instructions=instructions,
                    input=transcript
                )

                analysis = response.output_text

            st.success("English analysis completed!")

            st.header("🇦🇺 English Learning Analysis")
            st.markdown(analysis)

            st.download_button(
                "Download Analysis",
                analysis,
                file_name="speaky_analysis.md"
            )

        except Exception as e:
            st.error(f"Something went wrong: {e}")
