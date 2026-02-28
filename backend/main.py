import os
import json
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from dotenv import load_dotenv
import groq

load_dotenv()

app = FastAPI()

try:
    client = groq.Groq(api_key=os.getenv("GROQ_API_KEY", ""))
except Exception:
    client = None

@app.get("/api/health")
def health():
    return {"status": "ok"}

@app.post("/api/token")
async def login(req: Request):
    data = await req.json()
    return {"access_token": "dummy_token", "email": data.get("email"), "full_name": "Test User"}

@app.post("/api/register")
async def register(req: Request):
    data = await req.json()
    return {"access_token": "dummy_token", "email": data.get("email"), "full_name": data.get("full_name")}

@app.get("/api/config/languages")
def get_languages():
    languages = [
        {"id": "python", "name": "Python"},
        {"id": "javascript", "name": "JavaScript"},
        {"id": "typescript", "name": "TypeScript"},
        {"id": "java", "name": "Java"},
        {"id": "cpp", "name": "C++"},
        {"id": "csharp", "name": "C#"},
        {"id": "go", "name": "Go"},
        {"id": "rust", "name": "Rust"},
        {"id": "php", "name": "PHP"},
        {"id": "ruby", "name": "Ruby"},
    ]
    return {"languages": languages}

@app.get("/api/config/focus-areas")
def get_focus_areas():
    areas = [
        {"id": "bugs", "name": "Bugs", "icon": "fas fa-bug", "color": "#F87171"},
        {"id": "security", "name": "Security", "icon": "fas fa-shield-alt", "color": "#FB923C"},
        {"id": "performance", "name": "Performance", "icon": "fas fa-bolt", "color": "#FACC15"},
        {"id": "bestpractices", "name": "Best Practices", "icon": "fas fa-star", "color": "#4ADE80"},
    ]
    return {"focus_areas": areas}

class GenerateRequest(BaseModel):
    prompt: str
    language: str

@app.post("/api/generate")
async def generate_code(req: GenerateRequest):
    if not client:
        return JSONResponse(status_code=500, content={"error": "Groq client not initialized (missing API key)"})
    
    prompt = f"Write production-ready {req.language} code for the following request:\n{req.prompt}\n\nPlease provide ONLY the raw code without any markdown formatting or explanations."
    
    try:
        response = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model="llama-3.3-70b-versatile",
            stream=False,
        )
        return {"generated_code": response.choices[0].message.content}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

import asyncio
from fastapi.responses import StreamingResponse

class CodeRequest(BaseModel):
    code: str
    language: str = "python"
    focus_areas: list[str] = []

@app.post("/api/review")
async def review_code(req: CodeRequest):
    if not client:
        return {"review": "### 🔴 Critical Issues\n- API key missing.", "severity_counts": {"critical": 1,"high":0,"medium":0,"low":0}, "clean": False}
    try:
        system = (
            "You are an expert code reviewer. Analyse the provided code and return a structured markdown review.\n"
            "IMPORTANT: If the code is correct and has NO bugs, security issues, or major problems:\n"
            "  - Start your response with exactly: CLEAN_CODE\n"
            "  - Then give a brief positive summary\n"
            "If there ARE problems, structure your response with these headers when applicable:\n"
            "  ### 🔴 Critical Issues  ### 🟠 High Priority  ### 🟡 Medium Priority  ### 🟢 Low Priority\n"
            "Focus areas requested by user: " + (", ".join(req.focus_areas) if req.focus_areas else "All")
        )
        resp = client.chat.completions.create(
            messages=[{"role": "system", "content": system}, {"role": "user", "content": f"Language: {req.language}\n\n```\n{req.code}\n```"}],
            model="llama-3.3-70b-versatile", stream=False,
        )
        text = resp.choices[0].message.content
        clean = text.strip().startswith("CLEAN_CODE")
        if clean:
            text = text.replace("CLEAN_CODE", "").strip()
        counts = {"critical": text.count("🔴"), "high": text.count("🟠"), "medium": text.count("🟡"), "low": text.count("🟢")}
        return {"review": text, "severity_counts": counts, "clean": clean}
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.post("/api/review/stream")
async def review_code_stream(req: CodeRequest):
    if not client:
        async def err_stream():
            yield f"data: {json.dumps({'text': '### Error\n- API key not configured.'})}\n\n"
            yield "data: [DONE]\n\n"
        return StreamingResponse(err_stream(), media_type="text/event-stream")
    async def gen():
        system = (
            "You are an expert code reviewer. Analyse the provided code and return a structured markdown review.\n"
            "IMPORTANT: If the code is correct and has NO bugs, security issues, or major problems:\n"
            "  - Start your response with exactly: CLEAN_CODE\n"
            "  - Then give a brief positive summary\n"
            "If there ARE problems, use these headers: ### 🔴 Critical Issues  ### 🟠 High Priority  ### 🟡 Medium Priority  ### 🟢 Low Priority\n"
            "Focus areas: " + (", ".join(req.focus_areas) if req.focus_areas else "All")
        )
        stream = client.chat.completions.create(
            messages=[{"role": "system", "content": system}, {"role": "user", "content": f"Language: {req.language}\n\n```\n{req.code}\n```"}],
            model="llama-3.3-70b-versatile", stream=True,
        )
        for chunk in stream:
            delta = chunk.choices[0].delta.content or ""
            if delta:
                yield f"data: {json.dumps({'text': delta})}\n\n"
        yield "data: [DONE]\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream")

@app.post("/api/rewrite")
async def rewrite_code(req: CodeRequest):
    if not client:
        return {"rewritten_code": req.code, "diff_lines": [], "explanation": ""}
    try:
        prompt = (
            f"Rewrite the following {req.language} code to fix bugs, structure it better, improve security, and follow best practices.\n\n"
            f"```{req.language}\n{req.code}\n```\n\n"
            "Reply using EXACTLY this format — no extra text outside:\n"
            "---REWRITTEN---\n"
            f"```{req.language}\n<the completely improved code here>\n```\n"
            "---EXPLANATIONS---\n"
            "[ {\"line_snippet\": \"<a short unique snippet of the new code line>\", \"explanation\": \"<Why this line was changed or added>\"}, ... ]\n"
            "---SUMMARY---\n"
            "<1-2 sentence summary of all changes made>"
        )
        resp = client.chat.completions.create(
            messages=[{"role": "user", "content": prompt}],
            model="llama-3.3-70b-versatile", stream=False,
        )
        raw = resp.choices[0].message.content.strip()

        import re as _re
        import difflib

        def extract(tag_start, tag_end, text):
            pat = _re.compile(rf'{tag_start}(.*?){tag_end}', _re.DOTALL)
            m = pat.search(text)
            return m.group(1).strip() if m else ''

        code_section  = extract(r'---REWRITTEN---', r'---EXPLANATIONS---', raw)
        expl_section  = extract(r'---EXPLANATIONS---', r'---SUMMARY---', raw)
        summary_section  = raw.split('---SUMMARY---')[-1].strip() if '---SUMMARY---' in raw else ''

        # Strip code fences from code_section
        rewritten = _re.sub(r'^```[a-z]*\n?', '', code_section, flags=_re.IGNORECASE).strip()
        rewritten = _re.sub(r'\n?```$', '', rewritten).strip()
        if not rewritten:
            rewritten = req.code  # fallback
            
        # Parse explanations JSON
        explanations = []
        try:
            # clean up markdown from JSON block
            clean_json = _re.sub(r'^```[a-z]*\n?', '', expl_section, flags=_re.IGNORECASE).strip()
            clean_json = _re.sub(r'\n?```$', '', clean_json).strip()
            explanations = json.loads(clean_json)
        except:
            pass # ignore parse errors for explanations

        # Build accurate diff using difflib
        orig_lines = req.code.splitlines()
        new_lines = rewritten.splitlines()
        
        diff_lines = []
        d = difflib.ndiff(orig_lines, new_lines)
        for raw_line in d:
            line_str = str(raw_line)
            code_line = line_str[2:]
            typ = "same"
            if line_str.startswith("- "): typ = "remove"
            elif line_str.startswith("+ "): typ = "add"
            elif line_str.startswith("? "): continue # skip intra-line diff highlights
            
            # Find matching explanation if this line was added or changed (we match against the new code)
            expl_text = ""
            if typ == "add" and explanations:
                for ex in explanations:
                    if ex.get("line_snippet") and ex["line_snippet"].strip() in code_line:
                        expl_text = ex.get("explanation", "")
                        break
            
            diff_lines.append({
                "type": typ,
                "content": code_line,
                "explanation": expl_text
            })

        return {
            "rewritten_code": rewritten,
            "diff_lines": diff_lines,
            "explanation": summary_section or "Code has been rewritten with improvements.",
        }
    except Exception as e:
        return {"rewritten_code": req.code, "diff_lines": [], "explanation": f"Error: {str(e)}"}

def _groq_json(prompt: str) -> dict:
    """Call Groq and parse JSON response robustly."""
    import re as _re
    resp = client.chat.completions.create(
        messages=[{"role": "user", "content": prompt}],
        model="llama-3.3-70b-versatile", stream=False,
    )
    raw = resp.choices[0].message.content.strip()
    raw = _re.sub(r'^```[a-z]*\n?', '', raw, flags=_re.IGNORECASE).strip()
    raw = _re.sub(r'\n?```$', '', raw).strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        match = _re.search(r'\{[\s\S]*\}', raw)
        if match:
            return json.loads(match.group(0))
        raise

@app.post("/api/ast-analyze")
async def ast_analyze(req: CodeRequest):
    if not client:
        return {"metrics": {"loc": 0, "function_count": 0, "class_count": 0, "import_count": 0, "complexity_score": 0, "complexity_label": "Low"}, "functions": [], "classes": [], "imports": []}
    import re as _re
    lines = req.code.splitlines()
    loc = len([l for l in lines if l.strip() and not l.strip().startswith('#')])
    try:
        prompt = (
            f"You are a strict code parser. Analyze this {req.language} code for syntax errors.\n"
            f"CRITICAL INSTRUCTION: If the code is incomplete, has syntax errors, or is fundamentally broken, you MUST return ONLY this exact JSON:\n"
            f"{{\"error\": \"Code contains syntax errors. Please fix them before analysis.\"}}\n\n"
            f"DO NOT return the metrics structure if the code is invalid.\n"
            f"If the code IS perfectly valid, return ONLY JSON with this exact structure:\n"
            '{"metrics":{"loc":NUMBER,"function_count":NUMBER,"class_count":NUMBER,"import_count":NUMBER,"complexity_score":NUMBER,"complexity_label":"Low|Medium|High"},'
            '"functions":[{"name":"str","line":NUMBER,"complexity":NUMBER,"has_docstring":true|false,"args":["str"]}],'
            '"classes":[{"name":"str","line":NUMBER,"methods":["str"]}],'
            '"imports":[{"module":"str","type":"stdlib|third-party|local"}]}\n\n'
            f'Code (actual line count: {loc}):\n```\n{req.code}\n```\nReturn ONLY JSON.'
        )
        return _groq_json(prompt)
    except Exception as e:
        return {"metrics": {"loc": loc, "function_count": 0, "class_count": 0, "import_count": 0, "complexity_score": 0, "complexity_label": "Low"}, "functions": [], "classes": [], "imports": [], "error": str(e)}

@app.post("/api/code-smells")
async def code_smells(req: CodeRequest):
    if not client:
        return {"smell_count": 0, "summary": "API key missing.", "refactoring_priority": "low", "smells": []}
    try:
        prompt = (
            f"Analyze this {req.language} code for code smells and return ONLY JSON:\n"
            '{"smell_count":NUMBER,"summary":"str","refactoring_priority":"low|medium|high|immediate",'
            '"smells":[{"name":"str","severity":"low|medium|high|critical","description":"str","line_hint":"str","fix_suggestion":"str"}]}\n\n'
            f'Code:\n```\n{req.code}\n```\nReturn ONLY JSON. If no smells, return empty smells array.'
        )
        return _groq_json(prompt)
    except Exception as e:
        return {"smell_count": 0, "summary": f"Error: {str(e)}", "refactoring_priority": "low", "smells": []}

@app.post("/api/complexity")
async def complexity(req: CodeRequest):
    if not client:
        return {"overall": {"cyclomatic": 0, "halstead_volume": 0, "estimated_bugs": 0, "overall_label": "Low"}, "functions": []}
    try:
        prompt = (
            f"Analyze cyclomatic complexity of this {req.language} code. Return ONLY JSON:\n"
            '{"overall":{"cyclomatic":NUMBER,"halstead_volume":NUMBER,"estimated_bugs":NUMBER,"overall_label":"Low|Medium|High|Critical"},'
            '"functions":[{"name":"str","line":NUMBER,"loc":NUMBER,"cyclomatic":NUMBER,"cyclomatic_label":"Low|Medium|High|Very High","max_nesting":NUMBER,"params":NUMBER,"risk":"low|medium|high|critical"}]}\n\n'
            f'Code:\n```\n{req.code}\n```\nReturn ONLY JSON.'
        )
        return _groq_json(prompt)
    except Exception as e:
        return {"overall": {"cyclomatic": 0, "halstead_volume": 0, "estimated_bugs": 0, "overall_label": "Low"}, "functions": [], "error": str(e)}

@app.post("/api/time-complexity")
async def time_complexity(req: CodeRequest):
    if not client:
        return {"time_complexity": "Unknown", "space_complexity": "Unknown", "explanation": "API key missing."}
    try:
        prompt = (
            f"You are a strict code parser. Analyze the time and space complexity of this {req.language} code.\n"
            f"CRITICAL INSTRUCTION: If the code is incomplete, has syntax errors, or is fundamentally broken, you MUST return ONLY this exact JSON:\n"
            f"{{\"error\": \"Code contains syntax errors. Please fix them before analysis.\"}}\n\n"
            f"If the code IS perfectly valid, return ONLY JSON with this exact structure:\n"
            '{"time_complexity":"O(...)","space_complexity":"O(...)","explanation":"str"}\n\n'
            f'Code:\n```\n{req.code}\n```\nReturn ONLY JSON. Be specific per function if multiple.'
        )
        return _groq_json(prompt)
    except Exception as e:
        return {"time_complexity": "Unknown", "space_complexity": "Unknown", "explanation": str(e)}

@app.post("/api/dead-code")
async def dead_code(req: CodeRequest):
    if not client:
        return {"issue_count": 0, "by_type": {}, "issues": []}
    try:
        prompt = (
            f"Identify dead code (unused variables, functions, imports) in this {req.language} code. Return ONLY JSON:\n"
            '{"issue_count":NUMBER,"by_type":{"Unused Variable":[],"Unused Function":[],"Unused Import":[]},'
            '"issues":[{"type":"Unused Variable|Unused Function|Unused Import","name":"str","line":"str","severity":"low|medium|high","description":"str","fix":"str"}]}\n\n'
            f'Code:\n```\n{req.code}\n```\nReturn ONLY JSON. If no dead code, return empty issues array.'
        )
        data = _groq_json(prompt)
        # rebuild by_type grouping
        by_type: dict = {}
        for issue in data.get("issues", []):
            t = issue.get("type", "Other")
            by_type.setdefault(t, []).append(issue)
        data["by_type"] = by_type
        data["issue_count"] = len(data.get("issues", []))
        return data
    except Exception as e:
        return {"issue_count": 0, "by_type": {}, "issues": [], "error": str(e)}

@app.post("/api/type-coverage")
async def type_coverage(req: CodeRequest):
    if not client:
        return {"summary": {"grade": "F", "coverage_pct": 0, "total_annotations": 0, "total_possible": 0}, "functions": []}
    try:
        prompt = (
            f"Analyze type annotation coverage for functions/methods in this {req.language} code. Return ONLY JSON:\n"
            '{"summary":{"grade":"A|B|C|D|F","coverage_pct":NUMBER,"total_annotations":NUMBER,"total_possible":NUMBER},'
            '"functions":[{"name":"str","line":NUMBER,"total_params":NUMBER,"annotated_params":NUMBER,"has_return_annotation":true|false,"missing_param_annotations":["str"]}]}\n\n'
            f'Code:\n```\n{req.code}\n```\nReturn ONLY JSON.'
        )
        return _groq_json(prompt)
    except Exception as e:
        return {"summary": {"grade": "F", "coverage_pct": 0, "total_annotations": 0, "total_possible": 0}, "functions": [], "error": str(e)}

@app.post("/api/doc-coverage")
async def doc_coverage(req: CodeRequest):
    if not client:
        return {"summary": {"grade": "F", "coverage_pct": 0, "documented": 0, "undocumented": 0}, "items": [], "missing": []}
    try:
        prompt = (
            f"Analyze docstring/documentation coverage for functions, classes in this {req.language} code. Return ONLY JSON:\n"
            '{"summary":{"grade":"A|B|C|D|F","coverage_pct":NUMBER,"documented":NUMBER,"undocumented":NUMBER},'
            '"items":[{"name":"str","kind":"Function|Class|Method","line":NUMBER,"has_docstring":true|false,"quality":"none|minimal|basic|good","docstring_preview":"str"}],'
            '"missing":[{"kind":"str","name":"str","line":NUMBER,"suggestion":"str"}]}\n\n'
            f'Code:\n```\n{req.code}\n```\nReturn ONLY JSON.'
        )
        return _groq_json(prompt)
    except Exception as e:
        return {"summary": {"grade": "F", "coverage_pct": 0, "documented": 0, "undocumented": 0}, "items": [], "missing": [], "error": str(e)}

@app.get("/api/analytics")
async def analytics():
    return {
        "total_reviews": 142,
        "total_issues": {"critical": 5, "high": 12, "medium": 45, "low": 80},
        "by_language": [
            {"language": "Python", "reviews": 85, "critical": 2, "high": 8},
            {"language": "JavaScript", "reviews": 57, "critical": 3, "high": 4}
        ]
    }

@app.get("/api/history")
async def history():
    return {
        "history": [
            {"id": "rev-123", "date": "2026-02-27T10:00:00Z", "language": "Python", "snippet": "def hello():...", "issues": {"critical": 0, "high": 1, "medium": 2, "low": 0}, "complexity": "Low", "grade": "A"}
        ]
    }

class DetectLanguageRequest(BaseModel):
    code: str

@app.post("/api/detect-language")
async def detect_language(req: DetectLanguageRequest):
    return {"language": "python"}

@app.post("/api/logout")
async def logout():
    return {"status": "ok"}


app.mount("/static", StaticFiles(directory="../frontend"), name="static")

@app.get("/", response_class=HTMLResponse)
def read_login():
    with open("../frontend/login.html", "r", encoding="utf-8") as f:
        return f.read()

@app.get("/app", response_class=HTMLResponse)
def read_app():
    with open("../frontend/index.html", "r", encoding="utf-8") as f:
        return f.read()
