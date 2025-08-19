from fastapi import FastAPI, HTTPException, Depends, status, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from typing import Optional, List
import openai
import os
import uuid
from datetime import datetime, timedelta
import jwt
from passlib.context import CryptContext
import sqlite3
import json
from contextlib import contextmanager
from dotenv import load_dotenv
from html.parser import HTMLParser

# Load environment variables
load_dotenv()

# Initialize FastAPI app
app = FastAPI(
    title="AI Document Editor API",
    description="Backend API for AI-powered document editing",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security
security = HTTPBearer()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Configuration
SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-in-production")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
DATABASE_URL = "documents.db"

# Initialize OpenAI
if OPENAI_API_KEY:
    openai.api_key = OPENAI_API_KEY

# Database setup
def init_db():
    with sqlite3.connect(DATABASE_URL) as conn:
        cursor = conn.cursor()
        
        # Users table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        
        # Documents table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        """)
        
        # Check if ai_suggestions table exists and has the new columns
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='ai_suggestions'")
        table_exists = cursor.fetchone()
        
        if table_exists:
            # Check if position columns exist
            cursor.execute("PRAGMA table_info(ai_suggestions)")
            columns = [col[1] for col in cursor.fetchall()]
            
            if 'start_row' not in columns:
                # Drop the old table and recreate with new schema
                cursor.execute("DROP TABLE ai_suggestions")
                table_exists = None
        
        if not table_exists:
            # Create AI suggestions table
            cursor.execute("""
                CREATE TABLE ai_suggestions (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    document_id TEXT,
                    original_text TEXT NOT NULL,
                    suggested_text TEXT NOT NULL,
                    context TEXT,
                    accepted BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users (id),
                    FOREIGN KEY (document_id) REFERENCES documents (id)
                )
            """)
        
        conn.commit()

# Database context manager
@contextmanager
def get_db():
    conn = sqlite3.connect(DATABASE_URL)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()

# Pydantic models
class UserCreate(BaseModel):
    email: str
    password: str

class UserLogin(BaseModel):
    email: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str

class User(BaseModel):
    id: str
    email: str
    created_at: datetime

class DocumentCreate(BaseModel):
    title: str
    content: str

class DocumentUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None

class Document(BaseModel):
    id: str
    user_id: str
    title: str
    content: str
    created_at: datetime
    updated_at: datetime

class AISuggestionRequest(BaseModel):
    text: str
    context: Optional[str] = None
    document_id: Optional[str] = None

class AISuggestionResponse(BaseModel):
    id: str
    original_text: str
    suggested_text: str
    context: Optional[str] = None
    timestamp: datetime

class AISuggestionFeedback(BaseModel):
    suggestion_id: str
    accepted: bool

class ApplyChangeRequest(BaseModel):
    document_id: str
    suggestion_id: str
    original_text: str

# Utility functions
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(hours=24)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm="HS256")
    return encoded_jwt

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=["HS256"])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not validate credentials",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return user_id
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

def get_password_hash(password):
    return pwd_context.hash(password)

def verify_password(plain_password, hashed_password):
    return pwd_context.verify(plain_password, hashed_password)

# Initialize database on startup
@app.on_event("startup")
async def startup_event():
    init_db()

# Authentication endpoints
@app.post("/auth/register", response_model=Token)
async def register(user: UserCreate):
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Check if user already exists
        cursor.execute("SELECT id FROM users WHERE email = ?", (user.email,))
        if cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )
        
        # Create new user
        user_id = str(uuid.uuid4())
        password_hash = get_password_hash(user.password)
        
        cursor.execute(
            "INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)",
            (user_id, user.email, password_hash)
        )
        conn.commit()
        
        # Create access token
        access_token = create_access_token(data={"sub": user_id})
        return {"access_token": access_token, "token_type": "bearer"}

@app.post("/auth/login", response_model=Token)
async def login(user: UserLogin):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT id, password_hash FROM users WHERE email = ?", (user.email,))
        db_user = cursor.fetchone()
        
        if not db_user or not verify_password(user.password, db_user["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        access_token = create_access_token(data={"sub": db_user["id"]})
        return {"access_token": access_token, "token_type": "bearer"}

@app.get("/auth/me", response_model=User)
async def get_current_user(user_id: str = Depends(verify_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT id, email, created_at FROM users WHERE id = ?", (user_id,))
        user = cursor.fetchone()
        
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )
        
        return User(
            id=user["id"],
            email=user["email"],
            created_at=user["created_at"]
        )

# Document endpoints
@app.post("/documents", response_model=Document)
async def create_document(document: DocumentCreate):
    with get_db() as conn:
        cursor = conn.cursor()
        
        doc_id = str(uuid.uuid4())
        now = datetime.utcnow()
        user_id = "default-user"  # Use a default user ID
        
        cursor.execute(
            """INSERT INTO documents (id, user_id, title, content, created_at, updated_at) 
               VALUES (?, ?, ?, ?, ?, ?)""",
            (doc_id, user_id, document.title, document.content, now, now)
        )
        conn.commit()
        
        return Document(
            id=doc_id,
            user_id=user_id,
            title=document.title,
            content=document.content,
            created_at=now,
            updated_at=now
        )

@app.get("/documents", response_model=List[Document])
async def get_documents():
    with get_db() as conn:
        cursor = conn.cursor()
        user_id = "default-user"  # Use a default user ID
        cursor.execute(
            """SELECT id, user_id, title, content, created_at, updated_at 
               FROM documents WHERE user_id = ? ORDER BY updated_at DESC""",
            (user_id,)
        )
        documents = cursor.fetchall()
        
        return [
            Document(
                id=doc["id"],
                user_id=doc["user_id"],
                title=doc["title"],
                content=doc["content"],
                created_at=doc["created_at"],
                updated_at=doc["updated_at"]
            )
            for doc in documents
        ]

@app.get("/documents/{document_id}", response_model=Document)
async def get_document(document_id: str):
    with get_db() as conn:
        cursor = conn.cursor()
        user_id = "default-user"  # Use a default user ID
        cursor.execute(
            """SELECT id, user_id, title, content, created_at, updated_at 
               FROM documents WHERE id = ? AND user_id = ?""",
            (document_id, user_id)
        )
        document = cursor.fetchone()
        
        if not document:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document not found"
            )
        
        return Document(
            id=document["id"],
            user_id=document["user_id"],
            title=document["title"],
            content=document["content"],
            created_at=document["created_at"],
            updated_at=document["updated_at"]
        )

@app.put("/documents/{document_id}", response_model=Document)
async def update_document(
    document_id: str, 
    document_update: DocumentUpdate
):
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Check if document exists and belongs to user
        user_id = "default-user"  # Use a default user ID
        cursor.execute(
            "SELECT id FROM documents WHERE id = ? AND user_id = ?",
            (document_id, user_id)
        )
        if not cursor.fetchone():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document not found"
            )
        
        # Update document
        update_fields = []
        update_values = []
        
        if document_update.title is not None:
            update_fields.append("title = ?")
            update_values.append(document_update.title)
        
        if document_update.content is not None:
            update_fields.append("content = ?")
            update_values.append(document_update.content)
        
        if update_fields:
            update_fields.append("updated_at = ?")
            update_values.append(datetime.utcnow())
            update_values.append(document_id)
            update_values.append(user_id)
            
            cursor.execute(
                f"UPDATE documents SET {', '.join(update_fields)} WHERE id = ? AND user_id = ?",
                update_values
            )
            conn.commit()
        
        # Return updated document
        cursor.execute(
            """SELECT id, user_id, title, content, created_at, updated_at 
               FROM documents WHERE id = ? AND user_id = ?""",
            (document_id, user_id)
        )
        document = cursor.fetchone()
        
        return Document(
            id=document["id"],
            user_id=document["user_id"],
            title=document["title"],
            content=document["content"],
            created_at=document["created_at"],
            updated_at=document["updated_at"]
        )

@app.post("/documents/upload-html")
async def upload_html_document(
    file: UploadFile = File(...)
):
    """Upload and process an HTML document"""
    # Check file type
    if not file.filename.endswith(('.html', '.htm')):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must be an HTML file"
        )
    
    try:
        # Read file content
        content = await file.read()
        html_content = content.decode('utf-8')
        
        # Parse HTML to extract title
        class TitleExtractor(HTMLParser):
            def __init__(self):
                super().__init__()
                self.title = None
                self.in_title = False
                
            def handle_starttag(self, tag, attrs):
                if tag == 'title':
                    self.in_title = True
                    
            def handle_endtag(self, tag):
                if tag == 'title':
                    self.in_title = False
                    
            def handle_data(self, data):
                if self.in_title and not self.title:
                    self.title = data.strip()
        
        parser = TitleExtractor()
        parser.feed(html_content)
        
        # Use filename as title if no title tag found
        title = parser.title or file.filename.replace('.html', '').replace('.htm', '')
        
        # Create document in database
        with get_db() as conn:
            cursor = conn.cursor()
            doc_id = str(uuid.uuid4())
            now = datetime.utcnow()
            user_id = "default-user"
            
            cursor.execute(
                """INSERT INTO documents (id, user_id, title, content, created_at, updated_at) 
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (doc_id, user_id, title, html_content, now, now)
            )
            conn.commit()
            
            return {
                "id": doc_id,
                "title": title,
                "message": "HTML document uploaded successfully",
                "content": html_content
            }
            
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File encoding not supported. Please use UTF-8 encoded HTML files"
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error processing HTML file: {str(e)}"
        )

@app.delete("/documents/{document_id}")
async def delete_document(document_id: str):
    with get_db() as conn:
        cursor = conn.cursor()
        
        user_id = "default-user"  # Use a default user ID
        cursor.execute(
            "DELETE FROM documents WHERE id = ? AND user_id = ?",
            (document_id, user_id)
        )
        
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document not found"
            )
        
        conn.commit()
        return {"message": "Document deleted successfully"}

# AI suggestion endpoints
@app.post("/ai/suggest", response_model=AISuggestionResponse)
async def get_ai_suggestion(
    request: AISuggestionRequest
):
    try:
        # Generate AI suggestion
        if OPENAI_API_KEY:
            # Real OpenAI integration
            prompt = f"""Please improve the following text for grammar, clarity, and style.
            
            {'Context: ' + request.context if request.context else ''}
            
            Text to improve: "{request.text}"
            
            Please provide only the improved text without explanations."""
            
            from openai import OpenAI
            client = OpenAI(api_key=OPENAI_API_KEY)
            
            response = client.chat.completions.create(
                model="gpt-3.5-turbo",
                messages=[
                    {"role": "system", "content": "You are a helpful writing assistant. Improve the given text while maintaining its original meaning and tone unless specifically instructed otherwise."},
                    {"role": "user", "content": prompt}
                ],
                max_tokens=500,
                temperature=0.7
            )
            
            suggested_text = response.choices[0].message.content.strip()
        else:
            # Mock AI response for demo
            suggested_text = generate_mock_suggestion(request.text, request.context)
        
        # Save suggestion to database
        with get_db() as conn:
            cursor = conn.cursor()
            suggestion_id = str(uuid.uuid4())
            now = datetime.utcnow()
            
            user_id = "default-user"  # Use a default user ID
            
            cursor.execute(
                """INSERT INTO ai_suggestions (id, user_id, document_id, original_text, suggested_text, context, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (suggestion_id, user_id, request.document_id, request.text, suggested_text, request.context, now)
            )
            conn.commit()
            
            return AISuggestionResponse(
                id=suggestion_id,
                original_text=request.text,
                suggested_text=suggested_text,
                context=request.context,
                timestamp=now
            )
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error generating AI suggestion: {str(e)}"
        )

@app.post("/ai/feedback")
async def submit_ai_feedback(
    feedback: AISuggestionFeedback
):
    with get_db() as conn:
        cursor = conn.cursor()
        
        user_id = "default-user"  # Use a default user ID
        cursor.execute(
            "UPDATE ai_suggestions SET accepted = ? WHERE id = ? AND user_id = ?",
            (feedback.accepted, feedback.suggestion_id, user_id)
        )
        
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Suggestion not found"
            )
        
        conn.commit()
        return {"message": "Feedback recorded successfully"}

@app.post("/ai/apply-change")
async def apply_change_with_position(
    request: ApplyChangeRequest
):
    """Apply an AI suggestion to the document preserving HTML structure"""
    with get_db() as conn:
        cursor = conn.cursor()
        user_id = "default-user"
        
        # Get the suggestion
        cursor.execute(
            """SELECT suggested_text FROM ai_suggestions 
               WHERE id = ? AND user_id = ?""",
            (request.suggestion_id, user_id)
        )
        suggestion = cursor.fetchone()
        
        if not suggestion:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Suggestion not found"
            )
        
        # Get the document (HTML content)
        cursor.execute(
            """SELECT content FROM documents 
               WHERE id = ? AND user_id = ?""",
            (request.document_id, user_id)
        )
        document = cursor.fetchone()
        
        if not document:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document not found"
            )
        
        # The content is stored as HTML
        html_content = document["content"]
        
        # Simple replacement preserving HTML
        # Replace the original text with the suggested text
        new_content = html_content.replace(request.original_text, suggestion["suggested_text"])
        
        # Update the document with HTML content
        cursor.execute(
            """UPDATE documents SET content = ?, updated_at = ? 
               WHERE id = ? AND user_id = ?""",
            (new_content, datetime.utcnow(), request.document_id, user_id)
        )
        
        # Mark suggestion as accepted
        cursor.execute(
            "UPDATE ai_suggestions SET accepted = ? WHERE id = ? AND user_id = ?",
            (True, request.suggestion_id, user_id)
        )
        
        conn.commit()
        
        return {
            "message": "Change applied successfully",
            "new_content": new_content
        }

@app.get("/ai/suggestions", response_model=List[AISuggestionResponse])
async def get_ai_suggestions():
    with get_db() as conn:
        cursor = conn.cursor()
        user_id = "default-user"  # Use a default user ID
        cursor.execute(
            """SELECT id, original_text, suggested_text, context, created_at 
               FROM ai_suggestions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50""",
            (user_id,)
        )
        suggestions = cursor.fetchall()
        
        return [
            AISuggestionResponse(
                id=suggestion["id"],
                original_text=suggestion["original_text"],
                suggested_text=suggestion["suggested_text"],
                context=suggestion["context"],
                timestamp=suggestion["created_at"]
            )
            for suggestion in suggestions
        ]

# Mock AI suggestion function (for demo purposes)
def generate_mock_suggestion(text: str, context: Optional[str] = None) -> str:
    """Generate mock AI suggestions for demo purposes"""
    improvements = {
        "formal": {
            "don't": "do not",
            "can't": "cannot",
            "won't": "will not",
            "i'm": "I am",
            "you're": "you are"
        },
        "simple": {
            "utilize": "use",
            "facilitate": "help",
            "commence": "start",
            "endeavor": "try"
        }
    }
    
    improved_text = text
    
    # Apply context-specific improvements
    if context:
        if "formal" in context.lower():
            for informal, formal in improvements["formal"].items():
                improved_text = improved_text.replace(informal, formal)
        elif "simpl" in context.lower():
            for complex_word, simple in improvements["simple"].items():
                improved_text = improved_text.replace(complex_word, simple)
    
    # General improvements
    improved_text = improved_text.replace(" very ", " extremely ")
    
    # If no changes were made, add a generic improvement
    if improved_text == text:
        improved_text = f"{text} This statement could benefit from additional context and supporting details."
    
    return improved_text

# Health check endpoint
@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow()}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)