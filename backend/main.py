# from fastapi import FastAPI, File, UploadFile, HTTPException, Depends, Form
# from fastapi.middleware.cors import CORSMiddleware
# from pydantic import BaseModel
# from typing import Optional
# import numpy as np
# import os
# import json
# import base64
# from pathlib import Path
# import cv2

# # Try importing face_recognition with error handling
# try:
#     import face_recognition
#     FACE_RECOGNITION_AVAILABLE = True
# except ImportError:
#     FACE_RECOGNITION_AVAILABLE = False
#     print("Warning: face_recognition not available. Install with: pip install face_recognition")
#     print("Or install models: pip install https://github.com/ageitgey/face_recognition_models/archive/master.zip")

# app = FastAPI(title="Prisoner Video Call Authentication System")

# # CORS middleware
# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["*"],
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )

# # Directory setup
# DATA_DIR = Path("prisoner_data")
# FACE_DIR = DATA_DIR / "faces"
# USER_DB = DATA_DIR / "users.json"

# DATA_DIR.mkdir(exist_ok=True)
# FACE_DIR.mkdir(exist_ok=True)

# # Initialize user database
# if not USER_DB.exists():
#     with open(USER_DB, "w") as f:
#         json.dump({}, f)

# # Models
# class PhoneNumberRequest(BaseModel):
#     phone_number: str

# class AuthResponse(BaseModel):
#     success: bool
#     message: str
#     prisoner_id: Optional[str] = None
#     is_new_user: Optional[bool] = None

# # Helper functions
# def load_users():
#     with open(USER_DB, "r") as f:
#         return json.load(f)

# def save_users(users):
#     with open(USER_DB, "w") as f:
#         json.dump(users, f, indent=2)

# def get_face_encoding_from_upload(file_content: bytes):
#     """Extract face encoding from uploaded image"""
#     if not FACE_RECOGNITION_AVAILABLE:
#         raise HTTPException(status_code=500, detail="Face recognition not available. Please install: pip install face_recognition")
    
#     nparr = np.frombuffer(file_content, np.uint8)
#     img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
#     rgb_img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    
#     face_locations = face_recognition.face_locations(rgb_img)
    
#     if len(face_locations) == 0:
#         return None
    
#     if len(face_locations) > 1:
#         raise HTTPException(status_code=400, detail="Multiple faces detected. Please ensure only one face is visible.")
    
#     face_encodings = face_recognition.face_encodings(rgb_img, face_locations)
#     return face_encodings[0]

# def save_face_encoding(prisoner_id: str, encoding):
#     """Save face encoding to file"""
#     face_file = FACE_DIR / f"{prisoner_id}.npy"
#     np.save(face_file, encoding)

# def load_face_encoding(prisoner_id: str):
#     """Load face encoding from file"""
#     face_file = FACE_DIR / f"{prisoner_id}.npy"
#     if face_file.exists():
#         return np.load(face_file)
#     return None

# def compare_faces(known_encoding, new_encoding, tolerance=0.6):
#     """Compare two face encodings"""
#     if known_encoding is None or new_encoding is None:
#         return False
#     results = face_recognition.compare_faces([known_encoding], new_encoding, tolerance=tolerance)
#     return results[0]

# # API Endpoints
# @app.get("/")
# def root():
#     return {
#         "message": "Prisoner Video Call Authentication System",
#         "version": "1.0",
#         "endpoints": {
#             "check_phone": "/api/check-phone",
#             "verify_face": "/api/verify-face"
#         }
#     }

# @app.post("/api/check-phone", response_model=AuthResponse)
# async def check_phone_number(request: PhoneNumberRequest):
#     """
#     Step 1: Check if phone number exists in system
#     Returns prisoner_id if exists, or creates new entry
#     """
#     phone = request.phone_number.strip()
    
#     if not phone:
#         raise HTTPException(status_code=400, detail="Phone number is required")
    
#     users = load_users()
    
#     # Check if user exists
#     if phone in users:
#         return AuthResponse(
#             success=True,
#             message="Phone number found. Please proceed to face verification.",
#             prisoner_id=users[phone]["prisoner_id"],
#             is_new_user=False
#         )
#     else:
#         # Generate new prisoner ID
#         prisoner_id = f"PID{len(users) + 1001}"
        
#         users[phone] = {
#             "prisoner_id": prisoner_id,
#             "phone_number": phone,
#             "face_registered": False
#         }
#         save_users(users)
        
#         return AuthResponse(
#             success=True,
#             message="New user detected. Please proceed to face registration.",
#             prisoner_id=prisoner_id,
#             is_new_user=True
#         )

# @app.post("/api/verify-face", response_model=AuthResponse)
# async def verify_face(
#     phone_number: str = Form(...),
#     face_image: UploadFile = File(...)
# ):
#     """
#     Step 2: Verify or register face
#     - If new user: Store face encoding
#     - If existing user: Verify face matches stored encoding
#     """
#     users = load_users()
    
#     if phone_number not in users:
#         raise HTTPException(status_code=404, detail="Phone number not found. Please check phone number first.")
    
#     user = users[phone_number]
#     prisoner_id = user["prisoner_id"]
    
#     # Read and process uploaded image
#     file_content = await face_image.read()
    
#     try:
#         new_encoding = get_face_encoding_from_upload(file_content)
#     except Exception as e:
#         raise HTTPException(status_code=400, detail=f"Error processing image: {str(e)}")
    
#     if new_encoding is None:
#         raise HTTPException(status_code=400, detail="No face detected in image. Please upload a clear photo.")
    
#     # Check if this is first time registration
#     if not user["face_registered"]:
#         # Store face encoding for new user
#         save_face_encoding(prisoner_id, new_encoding)
        
#         users[phone_number]["face_registered"] = True
#         save_users(users)
        
#         return AuthResponse(
#             success=True,
#             message=f"Face registered successfully for Prisoner ID: {prisoner_id}",
#             prisoner_id=prisoner_id,
#             is_new_user=True
#         )
#     else:
#         # Verify face for existing user
#         stored_encoding = load_face_encoding(prisoner_id)
        
#         if stored_encoding is None:
#             raise HTTPException(status_code=500, detail="Stored face data not found. Please contact administrator.")
        
#         is_match = compare_faces(stored_encoding, new_encoding)
        
#         if is_match:
#             return AuthResponse(
#                 success=True,
#                 message=f"Face verified successfully. Welcome, Prisoner ID: {prisoner_id}",
#                 prisoner_id=prisoner_id,
#                 is_new_user=False
#             )
#         else:
#             return AuthResponse(
#                 success=False,
#                 message="Face verification failed. Unauthorized access attempt.",
#                 prisoner_id=prisoner_id,
#                 is_new_user=False
#             )

# @app.get("/api/user/{phone_number}")
# async def get_user_info(phone_number: str):
#     """Get user information by phone number"""
#     users = load_users()
    
#     if phone_number not in users:
#         raise HTTPException(status_code=404, detail="User not found")
    
#     user = users[phone_number]
#     return {
#         "prisoner_id": user["prisoner_id"],
#         "phone_number": user["phone_number"],
#         "face_registered": user["face_registered"]
#     }

# @app.delete("/api/user/{phone_number}")
# async def delete_user(phone_number: str):
#     """Delete user and associated face data"""
#     users = load_users()
    
#     if phone_number not in users:
#         raise HTTPException(status_code=404, detail="User not found")
    
#     prisoner_id = users[phone_number]["prisoner_id"]
    
#     # Delete face encoding file
#     face_file = FACE_DIR / f"{prisoner_id}.npy"
#     if face_file.exists():
#         face_file.unlink()
    
#     # Remove from database
#     del users[phone_number]
#     save_users(users)
    
#     return {"message": f"User {prisoner_id} deleted successfully"}

# @app.get("/api/stats")
# async def get_stats():
#     """Get system statistics"""
#     users = load_users()
    
#     total_users = len(users)
#     registered_faces = sum(1 for u in users.values() if u["face_registered"])
    
#     return {
#         "total_users": total_users,
#         "registered_faces": registered_faces,
#         "pending_registration": total_users - registered_faces
#     }

# if __name__ == "__main__":
#     import uvicorn
#     uvicorn.run(app, host="0.0.0.0", port=8000)


from fastapi import FastAPI, File, UploadFile, HTTPException, Depends, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import numpy as np
import os
import json
import base64
from pathlib import Path
import cv2

# Try importing face_recognition with error handling
try:
    import face_recognition
    FACE_RECOGNITION_AVAILABLE = True
except ImportError:
    FACE_RECOGNITION_AVAILABLE = False
    print("Warning: face_recognition not available. Install with: pip install face_recognition")
    print("Or install models: pip install https://github.com/ageitgey/face_recognition_models/archive/master.zip")

app = FastAPI(title="Prisoner Video Call Authentication System")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Directory setup
DATA_DIR = Path("prisoner_data")
FACE_DIR = DATA_DIR / "faces"
USER_DB = DATA_DIR / "users.json"

DATA_DIR.mkdir(exist_ok=True)
FACE_DIR.mkdir(exist_ok=True)

# Initialize user database
if not USER_DB.exists():
    with open(USER_DB, "w") as f:
        json.dump({}, f)

# Models
class PhoneNumberRequest(BaseModel):
    phone_number: str

class AuthResponse(BaseModel):
    success: bool
    message: str
    prisoner_id: Optional[str] = None
    phone_number: Optional[str] = None
    is_new_user: Optional[bool] = None
    requires_registration: Optional[bool] = None

# Helper functions
def load_users():
    with open(USER_DB, "r") as f:
        return json.load(f)

def save_users(users):
    with open(USER_DB, "w") as f:
        json.dump(users, f, indent=2)

def get_face_encoding_from_upload(file_content: bytes):
    """Extract face encoding from uploaded image"""
    if not FACE_RECOGNITION_AVAILABLE:
        raise HTTPException(status_code=500, detail="Face recognition not available. Please install: pip install face_recognition")
    
    nparr = np.frombuffer(file_content, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    rgb_img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    
    face_locations = face_recognition.face_locations(rgb_img)
    
    if len(face_locations) == 0:
        return None
    
    if len(face_locations) > 1:
        raise HTTPException(status_code=400, detail="Multiple faces detected. Please ensure only one face is visible.")
    
    face_encodings = face_recognition.face_encodings(rgb_img, face_locations)
    return face_encodings[0]

def save_face_encoding(prisoner_id: str, encoding):
    """Save face encoding to file"""
    face_file = FACE_DIR / f"{prisoner_id}.npy"
    np.save(face_file, encoding)

def load_face_encoding(prisoner_id: str):
    """Load face encoding from file"""
    face_file = FACE_DIR / f"{prisoner_id}.npy"
    if face_file.exists():
        return np.load(face_file)
    return None

def compare_faces(known_encoding, new_encoding, tolerance=0.6):
    """Compare two face encodings"""
    if known_encoding is None or new_encoding is None:
        return False
    results = face_recognition.compare_faces([known_encoding], new_encoding, tolerance=tolerance)
    return results[0]

def find_matching_user(new_encoding):
    """Search all stored faces to find a match"""
    users = load_users()
    
    for phone, user_data in users.items():
        if user_data.get("face_registered", False):
            prisoner_id = user_data["prisoner_id"]
            stored_encoding = load_face_encoding(prisoner_id)
            
            if stored_encoding is not None:
                is_match = compare_faces(stored_encoding, new_encoding)
                if is_match:
                    return user_data
    
    return None

# API Endpoints
@app.get("/")
def root():
    return {
        "message": "Prisoner Video Call Authentication System",
        "version": "2.0",
        "flow": "Face first, then phone number if needed",
        "endpoints": {
            "verify_face_only": "/api/verify-face-only",
            "register_with_phone": "/api/register-with-phone"
        }
    }

@app.post("/api/verify-face-only", response_model=AuthResponse)
async def verify_face_only(
    face_image: UploadFile = File(...)
):
    """
    Step 1: Try to authenticate with face only
    - If face recognized: Login successful
    - If face not recognized: Request phone number for registration
    """
    # Read and process uploaded image
    file_content = await face_image.read()
    
    try:
        new_encoding = get_face_encoding_from_upload(file_content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing image: {str(e)}")
    
    if new_encoding is None:
        raise HTTPException(status_code=400, detail="No face detected in image. Please upload a clear photo.")
    
    # Try to find matching user
    matching_user = find_matching_user(new_encoding)
    
    if matching_user:
        # User found - Login successful
        return AuthResponse(
            success=True,
            message=f"Welcome back! Face verified successfully.",
            prisoner_id=matching_user["prisoner_id"],
            phone_number=matching_user["phone_number"],
            is_new_user=False,
            requires_registration=False
        )
    else:
        # User not found - Need phone number for registration
        return AuthResponse(
            success=False,
            message="Face not recognized. Please provide your phone number to register.",
            is_new_user=True,
            requires_registration=True
        )

@app.post("/api/register-with-phone", response_model=AuthResponse)
async def register_with_phone(
    phone_number: str = Form(...),
    face_image: UploadFile = File(...)
):
    """
    Step 2: Register new user with phone number and face
    This is only called when face verification fails
    """
    users = load_users()
    
    # Check if phone number already exists
    if phone_number in users:
        raise HTTPException(status_code=400, detail="Phone number already registered. Please try face login again.")
    
    # Read and process uploaded image
    file_content = await face_image.read()
    
    try:
        new_encoding = get_face_encoding_from_upload(file_content)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error processing image: {str(e)}")
    
    if new_encoding is None:
        raise HTTPException(status_code=400, detail="No face detected in image. Please upload a clear photo.")
    
    # Generate new prisoner ID
    prisoner_id = f"PID{len(users) + 1001}"
    
    # Save face encoding
    save_face_encoding(prisoner_id, new_encoding)
    
    # Save user data
    users[phone_number] = {
        "prisoner_id": prisoner_id,
        "phone_number": phone_number,
        "face_registered": True
    }
    save_users(users)
    
    return AuthResponse(
        success=True,
        message=f"Registration successful! Your Prisoner ID is {prisoner_id}",
        prisoner_id=prisoner_id,
        phone_number=phone_number,
        is_new_user=True,
        requires_registration=False
    )

@app.get("/api/user/{phone_number}")
async def get_user_info(phone_number: str):
    """Get user information by phone number"""
    users = load_users()
    
    if phone_number not in users:
        raise HTTPException(status_code=404, detail="User not found")
    
    user = users[phone_number]
    return {
        "prisoner_id": user["prisoner_id"],
        "phone_number": user["phone_number"],
        "face_registered": user["face_registered"]
    }

@app.delete("/api/user/{phone_number}")
async def delete_user(phone_number: str):
    """Delete user and associated face data"""
    users = load_users()
    
    if phone_number not in users:
        raise HTTPException(status_code=404, detail="User not found")
    
    prisoner_id = users[phone_number]["prisoner_id"]
    
    # Delete face encoding file
    face_file = FACE_DIR / f"{prisoner_id}.npy"
    if face_file.exists():
        face_file.unlink()
    
    # Remove from database
    del users[phone_number]
    save_users(users)
    
    return {"message": f"User {prisoner_id} deleted successfully"}

@app.get("/api/stats")
async def get_stats():
    """Get system statistics"""
    users = load_users()
    
    total_users = len(users)
    registered_faces = sum(1 for u in users.values() if u["face_registered"])
    
    return {
        "total_users": total_users,
        "registered_faces": registered_faces,
        "pending_registration": total_users - registered_faces
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)