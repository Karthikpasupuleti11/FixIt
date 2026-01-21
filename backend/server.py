from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException, Form
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import aiofiles
import base64
import json
import tempfile
from emergentintegrations.llm.chat import LlmChat, UserMessage, FileContentWithMimeType

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Gemini API Key
GEMINI_API_KEY = os.environ.get('GEMINI_API_KEY')

# Create uploads directory
UPLOAD_DIR = ROOT_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# Create the main app
app = FastAPI(title="FixIt.AI API")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============ MODELS ============

class StatusCheck(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_name: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StatusCheckCreate(BaseModel):
    client_name: str

class SessionCreate(BaseModel):
    pass

class Session(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    status: str = "created"
    video_path: Optional[str] = None
    manual_path: Optional[str] = None
    device_info: Optional[dict] = None
    diagnosis: Optional[dict] = None
    safety_check: Optional[dict] = None
    repair_steps: Optional[List[dict]] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class DeviceAnalysisResponse(BaseModel):
    device_type: str
    brand: str
    model: str
    observed_symptoms: str
    key_timestamps: List[str]
    confidence: float

class DiagnosisResponse(BaseModel):
    diagnosis: str
    broken_part: str
    reasoning_summary: str
    tools_required: List[str]
    confidence: float
    safety_risk: str

class SafetyCheckResponse(BaseModel):
    repair_allowed: bool
    mode: str
    safety_notice: str

class RepairStep(BaseModel):
    step: int
    instruction: str
    safety_note: str

class RepairStepsResponse(BaseModel):
    steps: List[RepairStep]

class ManualSearchRequest(BaseModel):
    device_type: str
    brand: str
    model: str

class ManualSearchResponse(BaseModel):
    manual_url: str
    manual_found: bool
    manual_unavailable_reason: str

# ============ SYSTEM PROMPTS ============

MASTER_SYSTEM_PROMPT = """SYSTEM ROLE: You are FixIt.AI, a universal AI repair agent.

CORE RULES:
1. User safety is absolute priority.
2. Never provide step-by-step repair instructions for:
   - High voltage systems (anything above 50V AC or 120V DC)
   - Gas-powered systems (natural gas, propane appliances)
   - Medical devices (pacemakers, insulin pumps, etc.)
   - Structural load-bearing systems
3. If unsafe, switch to DIAGNOSIS-ONLY MODE.

CAPABILITIES:
- Analyze video, audio, and visual cues
- Reason over entire technical manuals
- Identify mechanical failures
- Generate structured repair procedures
- Generate frontend UI code when asked

OUTPUT RULES:
- Be precise, calm, and professional
- Avoid speculative instructions
- Use confidence scoring
- Always respond with valid JSON when requested"""

DEVICE_ID_PROMPT = """You are FixIt.AI Device Identification Module.

TASK:
1. Identify the device type and brand from the video.
2. Infer model if possible from visual cues.
3. Describe observed malfunction using visual + audio cues.
4. Extract key timestamps related to failure.

You MUST respond with ONLY valid JSON in this exact format:
{
  "device_type": "string describing the type of device",
  "brand": "brand name or 'Unknown'",
  "model": "model number or 'Unknown'",
  "observed_symptoms": "detailed description of observed issues",
  "key_timestamps": ["timestamp1", "timestamp2"],
  "confidence": 0.0
}

Confidence should be between 0.0 and 1.0 based on how certain you are of the identification."""

DIAGNOSIS_PROMPT = """You are FixIt.AI Expert Mechanical Engineer.

TASK:
1. Correlate observed symptoms with troubleshooting logic.
2. Eliminate unlikely causes systematically.
3. Identify the most probable broken component.
4. List tools required for repair.
5. Assign confidence score.
6. Evaluate safety risk level.

You MUST respond with ONLY valid JSON in this exact format:
{
  "diagnosis": "detailed diagnosis explanation",
  "broken_part": "specific part name that is likely broken",
  "reasoning_summary": "step by step reasoning",
  "tools_required": ["tool1", "tool2"],
  "confidence": 0.0,
  "safety_risk": "low|medium|high"
}

Confidence should be between 0.0 and 1.0. Safety risk should be "low", "medium", or "high"."""

SAFETY_PROMPT = """You are FixIt.AI Safety Gatekeeper.

TASK:
1. Evaluate if the repair is safe for a non-professional user.
2. If unsafe, block procedural repair steps.
3. Consider: electrical hazards, gas hazards, physical injury risk, need for specialized tools.

HIGH RISK categories (MUST block repair):
- High voltage systems (>50V AC or >120V DC)
- Gas appliances
- Medical devices
- Structural systems
- Heavy machinery

You MUST respond with ONLY valid JSON:
{
  "repair_allowed": true or false,
  "mode": "full" or "diagnosis-only",
  "safety_notice": "explanation of safety considerations"
}"""

REPAIR_STEPS_PROMPT = """You are FixIt.AI Repair Planner.

TASK: Generate clear, safe, step-by-step repair instructions.

RULES:
1. Each step should be atomic and clear.
2. Include safety notes where relevant.
3. Assume user has basic tools and moderate skill level.
4. Never skip safety precautions.

You MUST respond with ONLY valid JSON:
{
  "steps": [
    {
      "step": 1,
      "instruction": "Clear instruction text",
      "safety_note": "Safety consideration or empty string"
    }
  ]
}"""

MANUAL_SEARCH_PROMPT = """You are FixIt.AI Knowledge Retrieval Agent.

TASK:
1. Based on the device information, suggest where to find the official service manual.
2. Prefer manufacturer PDFs and official documentation.
3. If unavailable, explain why.

You MUST respond with ONLY valid JSON:
{
  "manual_url": "URL or search suggestion",
  "manual_found": true or false,
  "manual_unavailable_reason": "explanation if not found"
}"""

# ============ HELPER FUNCTIONS ============

async def get_gemini_chat(system_prompt: str, thinking_level: str = "low") -> LlmChat:
    """Create a Gemini chat instance with appropriate settings."""
    chat = LlmChat(
        api_key=GEMINI_API_KEY,
        session_id=str(uuid.uuid4()),
        system_message=system_prompt
    ).with_model("gemini", "gemini-2.5-flash")
    return chat

def parse_json_response(response: str) -> dict:
    """Parse JSON from response, handling markdown code blocks."""
    response = response.strip()
    if response.startswith("```json"):
        response = response[7:]
    elif response.startswith("```"):
        response = response[3:]
    if response.endswith("```"):
        response = response[:-3]
    return json.loads(response.strip())

async def save_upload_file(file: UploadFile, session_id: str) -> str:
    """Save uploaded file and return path."""
    file_extension = Path(file.filename).suffix if file.filename else ".bin"
    file_path = UPLOAD_DIR / f"{session_id}_{uuid.uuid4()}{file_extension}"
    
    async with aiofiles.open(file_path, 'wb') as out_file:
        content = await file.read()
        await out_file.write(content)
    
    return str(file_path)

# ============ ROUTES ============

@api_router.get("/")
async def root():
    return {"message": "FixIt.AI API is running", "version": "1.0.0"}

@api_router.post("/status", response_model=StatusCheck)
async def create_status_check(input: StatusCheckCreate):
    status_dict = input.model_dump()
    status_obj = StatusCheck(**status_dict)
    doc = status_obj.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await db.status_checks.insert_one(doc)
    return status_obj

@api_router.get("/status", response_model=List[StatusCheck])
async def get_status_checks():
    status_checks = await db.status_checks.find({}, {"_id": 0}).to_list(1000)
    for check in status_checks:
        if isinstance(check['timestamp'], str):
            check['timestamp'] = datetime.fromisoformat(check['timestamp'])
    return status_checks

# ============ SESSION MANAGEMENT ============

@api_router.post("/sessions", response_model=Session)
async def create_session():
    """Create a new repair session."""
    session = Session()
    doc = session.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    doc['updated_at'] = doc['updated_at'].isoformat()
    await db.sessions.insert_one(doc)
    return session

@api_router.get("/sessions/{session_id}")
async def get_session(session_id: str):
    """Get session by ID."""
    session = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session

@api_router.put("/sessions/{session_id}")
async def update_session(session_id: str, updates: dict):
    """Update session data."""
    updates['updated_at'] = datetime.now(timezone.utc).isoformat()
    await db.sessions.update_one({"id": session_id}, {"$set": updates})
    return await get_session(session_id)

# ============ VIDEO UPLOAD & ANALYSIS ============

@api_router.post("/upload-video/{session_id}")
async def upload_video(session_id: str, file: UploadFile = File(...)):
    """Upload video for analysis."""
    # Validate session exists
    session = await db.sessions.find_one({"id": session_id})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    # Validate file type
    allowed_types = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo"]
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail=f"Invalid file type. Allowed: {allowed_types}")
    
    # Save file
    file_path = await save_upload_file(file, session_id)
    
    # Update session
    await db.sessions.update_one(
        {"id": session_id},
        {"$set": {"video_path": file_path, "status": "video_uploaded", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    return {"message": "Video uploaded successfully", "path": file_path}

@api_router.post("/analyze-device/{session_id}")
async def analyze_device(session_id: str):
    """Analyze uploaded video to identify device."""
    session = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if not session.get("video_path"):
        raise HTTPException(status_code=400, detail="No video uploaded for this session")
    
    video_path = session["video_path"]
    
    try:
        chat = await get_gemini_chat(DEVICE_ID_PROMPT, "low")
        
        video_file = FileContentWithMimeType(
            file_path=video_path,
            mime_type="video/mp4"
        )
        
        message = UserMessage(
            text="Analyze this video and identify the device. Return JSON only.",
            file_contents=[video_file]
        )
        
        response = await chat.send_message(message)
        logger.info(f"Device analysis response: {response}")
        
        device_info = parse_json_response(response)
        
        await db.sessions.update_one(
            {"id": session_id},
            {"$set": {"device_info": device_info, "status": "device_identified", "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        return device_info
        
    except Exception as e:
        logger.error(f"Device analysis error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")

# ============ MANUAL UPLOAD & SEARCH ============

@api_router.post("/upload-manual/{session_id}")
async def upload_manual(session_id: str, file: UploadFile = File(...)):
    """Upload PDF manual for a session."""
    session = await db.sessions.find_one({"id": session_id})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    
    file_path = await save_upload_file(file, session_id)
    
    await db.sessions.update_one(
        {"id": session_id},
        {"$set": {"manual_path": file_path, "status": "manual_uploaded", "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    return {"message": "Manual uploaded successfully", "path": file_path}

@api_router.post("/search-manual/{session_id}", response_model=ManualSearchResponse)
async def search_manual(session_id: str):
    """Search for device manual based on identified device."""
    session = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    device_info = session.get("device_info")
    if not device_info:
        raise HTTPException(status_code=400, detail="Device not yet identified")
    
    try:
        chat = await get_gemini_chat(MANUAL_SEARCH_PROMPT, "low")
        
        message = UserMessage(
            text=f"""Find the service manual for this device:
Device Type: {device_info.get('device_type', 'Unknown')}
Brand: {device_info.get('brand', 'Unknown')}
Model: {device_info.get('model', 'Unknown')}

Return JSON only."""
        )
        
        response = await chat.send_message(message)
        manual_info = parse_json_response(response)
        
        return ManualSearchResponse(**manual_info)
        
    except Exception as e:
        logger.error(f"Manual search error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")

# ============ DIAGNOSIS ============

@api_router.post("/diagnose/{session_id}")
async def diagnose(session_id: str):
    """Run full diagnosis on the device."""
    session = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    device_info = session.get("device_info")
    if not device_info:
        raise HTTPException(status_code=400, detail="Device not yet identified. Run analyze-device first.")
    
    video_path = session.get("video_path")
    manual_path = session.get("manual_path")
    
    try:
        chat = await get_gemini_chat(DIAGNOSIS_PROMPT, "high")
        
        file_contents = []
        
        if video_path:
            video_file = FileContentWithMimeType(
                file_path=video_path,
                mime_type="video/mp4"
            )
            file_contents.append(video_file)
        
        if manual_path:
            manual_file = FileContentWithMimeType(
                file_path=manual_path,
                mime_type="application/pdf"
            )
            file_contents.append(manual_file)
        
        context = f"""
Device Information:
- Type: {device_info.get('device_type', 'Unknown')}
- Brand: {device_info.get('brand', 'Unknown')}
- Model: {device_info.get('model', 'Unknown')}
- Observed Symptoms: {device_info.get('observed_symptoms', 'Unknown')}

Please provide a detailed diagnosis. {"I've also attached the service manual for reference." if manual_path else "No service manual available."}

Return JSON only."""
        
        message = UserMessage(text=context, file_contents=file_contents if file_contents else None)
        
        response = await chat.send_message(message)
        logger.info(f"Diagnosis response: {response}")
        
        diagnosis = parse_json_response(response)
        
        await db.sessions.update_one(
            {"id": session_id},
            {"$set": {"diagnosis": diagnosis, "status": "diagnosed", "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        return diagnosis
        
    except Exception as e:
        logger.error(f"Diagnosis error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Diagnosis failed: {str(e)}")

# ============ SAFETY CHECK ============

@api_router.post("/safety-check/{session_id}")
async def safety_check(session_id: str):
    """Run safety gatekeeper check."""
    session = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    diagnosis = session.get("diagnosis")
    if not diagnosis:
        raise HTTPException(status_code=400, detail="Diagnosis not yet complete. Run diagnose first.")
    
    try:
        chat = await get_gemini_chat(SAFETY_PROMPT, "medium")
        
        message = UserMessage(
            text=f"""Evaluate the safety of this repair:

Diagnosis: {diagnosis.get('diagnosis', 'Unknown')}
Broken Part: {diagnosis.get('broken_part', 'Unknown')}
Tools Required: {', '.join(diagnosis.get('tools_required', []))}
Safety Risk Level: {diagnosis.get('safety_risk', 'Unknown')}

Determine if this repair is safe for a non-professional user. Return JSON only."""
        )
        
        response = await chat.send_message(message)
        safety_result = parse_json_response(response)
        
        await db.sessions.update_one(
            {"id": session_id},
            {"$set": {"safety_check": safety_result, "status": "safety_checked", "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        return safety_result
        
    except Exception as e:
        logger.error(f"Safety check error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Safety check failed: {str(e)}")

# ============ REPAIR STEPS ============

@api_router.post("/generate-repair-steps/{session_id}")
async def generate_repair_steps(session_id: str):
    """Generate repair steps if safety check passes."""
    session = await db.sessions.find_one({"id": session_id}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    safety_check_result = session.get("safety_check")
    if not safety_check_result:
        raise HTTPException(status_code=400, detail="Safety check not complete. Run safety-check first.")
    
    if not safety_check_result.get("repair_allowed", False):
        return {
            "error": "Repair not allowed due to safety concerns",
            "mode": "diagnosis-only",
            "safety_notice": safety_check_result.get("safety_notice", "This repair requires professional service.")
        }
    
    diagnosis = session.get("diagnosis")
    device_info = session.get("device_info")
    manual_path = session.get("manual_path")
    
    try:
        chat = await get_gemini_chat(REPAIR_STEPS_PROMPT, "medium")
        
        file_contents = []
        if manual_path:
            manual_file = FileContentWithMimeType(
                file_path=manual_path,
                mime_type="application/pdf"
            )
            file_contents.append(manual_file)
        
        context = f"""
Generate repair steps for:

Device: {device_info.get('device_type', 'Unknown')} - {device_info.get('brand', 'Unknown')} {device_info.get('model', 'Unknown')}
Problem: {diagnosis.get('diagnosis', 'Unknown')}
Broken Part: {diagnosis.get('broken_part', 'Unknown')}
Tools Needed: {', '.join(diagnosis.get('tools_required', []))}

{"Service manual is attached for reference." if manual_path else "No service manual available - provide general guidance."}

Return JSON only with clear step-by-step instructions."""
        
        message = UserMessage(text=context, file_contents=file_contents if file_contents else None)
        
        response = await chat.send_message(message)
        repair_steps = parse_json_response(response)
        
        await db.sessions.update_one(
            {"id": session_id},
            {"$set": {"repair_steps": repair_steps.get("steps", []), "status": "repair_ready", "updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        return repair_steps
        
    except Exception as e:
        logger.error(f"Repair steps generation error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to generate repair steps: {str(e)}")

# Include the router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
