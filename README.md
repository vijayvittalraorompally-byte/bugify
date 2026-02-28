# Bugify — AI-Powered Code Intelligence 🐛

Welcome to **Bugify**, an advanced, full-stack AI Code Intelligence platform. Bugify leverages the power of Gross/Llama-3.3-70b-versatile to act as your sophisticated pair-programmer, providing deep analysis, code improvement suggestions, and generation—all wrapped in a stunning, modern web UI.

## 🌟 Key Features

*   **Intelligent Code Review**: Analyzes code snippets across 10+ languages (Python, JavaScript, C++, Java, etc.) for logical errors, security vulnerabilities, and stylistic improvements.
*   **Fix & Rewrite Engine**: Not only tells you what's wrong, but writes the optimized solution for you! It uses precise line-by-line diffing (via `difflib`) to show you exactly what changed alongside *inline, line-by-line explanations* of why the AI made the change.
*   **Robust Analysis Suite**: 
    *   **AST Analyzer**: Inspects Abstract Syntax Trees and immediately flags broken/invalid syntax.
    *   **Code Smells Detector**: Identifies anti-patterns and maintainability issues.
    *   **Time & Space Complexity**: Provides Big-O notation breakdowns for your algorithms.
    *   **Cyclomatic Complexity**: Highlights overly complex branching logic.
    *   **Coverage Tools**: Analyzes Dead Code, Type Coverage, and Documentation Coverage.
*   **AI Code Generator**: Describe what you need in plain English, and Bugify will generate the boilerplate or complete implementation, complete with syntax highlighting and a 1-click "Copy Code" feature.
*   **Modern UI/UX**: Built with a beautiful, responsive "Warm Light" theme featuring CSS radial gradients, glassmorphic cards, and sleek animations. 

## 🏗️ Architecture

Bugify utilizes a decoupled architecture communicating via REST APIs:

*   **Frontend**: Pure HTML, Vanilla CSS, and JavaScript. Zero complex frameworks required. It relies on `highlight.js` for code formatting and `marked.js` for markdown rendering.
*   **Backend**: A high-performance Python `FastAPI` server. It manages the endpoints, handles strict JSON parsing for the LLM responses, and uses `difflib.ndiff` for precise character tracking.
*   **AI Engine**: Powered by the Groq SDK using the `llama-3.3-70b-versatile` model for lightning-fast, highly accurate code intelligence.

## 🚀 Getting Started

### Prerequisites
*   Python 3.8+
*   A Groq API Key

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/vijayvittalraorompally-byte/bugify.git
   cd bugify
   ```

2. **Set up the Backend:**
   Navigate into the backend directory, create a virtual environment, and install requirements (FastAPI, Uvicorn, Groq).
   ```bash
   cd backend
   python -m venv venv
   source venv/bin/activate  # On Windows: .\venv\Scripts\activate
   pip install fastapi uvicorn groq python-multipart
   ```

3. **Configure Environment Variables:**
   Create a `.env` file in the `backend` directory and add your Groq API key:
   ```env
   GROQ_API_KEY=your_api_key_here
   ```

4. **Run the Server:**
   Start the FastAPI app using Uvicorn with auto-reload. The backend serves the frontend static files automatically!
   ```bash
   uvicorn main:app --reload --port 8000
   ```

5. **Access the App:**
   Open your browser and navigate to `http://127.0.0.1:8000`. You will be greeted by the Bugify Sign-In page!

## 🤝 Contributing
Contributions, issues, and feature requests are welcome! Feel free to check the issues page.

## 📝 License
This project is powered by [Groq](https://groq.com/) and [Meta Llama](https://llama.meta.com/).
