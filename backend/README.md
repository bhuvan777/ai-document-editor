# FastAPI Backend for AI Document Editor

A comprehensive backend API built with FastAPI to support the AI-powered document editor frontend.

## Features

### Authentication & User Management
- **User Registration & Login**: Secure JWT-based authentication
- **Password Hashing**: Bcrypt encryption for secure password storage
- **Token Management**: JWT tokens with configurable expiration

### Document Management
- **CRUD Operations**: Create, read, update, delete documents
- **User Isolation**: Each user can only access their own documents
- **Document History**: Automatic timestamps for creation and updates
- **Bulk Operations**: Retrieve all user documents with pagination support

### AI Integration
- **OpenAI Integration**: Real GPT-3.5-turbo/GPT-4 integration for text improvements
- **Mock AI Service**: Demo mode with intelligent mock responses
- **Context-Aware Suggestions**: Support for user-provided context and instructions
- **Suggestion History**: Track all AI suggestions and user feedback
- **Feedback System**: Record whether users accept or reject suggestions

### Database
- **SQLite Database**: Lightweight, file-based database for easy deployment
- **Relational Design**: Proper foreign key relationships between users, documents, and suggestions
- **Automatic Schema**: Database tables created automatically on startup

## API Endpoints

### Authentication
- `POST /auth/register` - Register new user
- `POST /auth/login` - User login
- `GET /auth/me` - Get current user info

### Documents
- `POST /documents` - Create new document
- `GET /documents` - Get all user documents
- `GET /documents/{id}` - Get specific document
- `PUT /documents/{id}` - Update document
- `DELETE /documents/{id}` - Delete document

### AI Suggestions
- `POST /ai/suggest` - Get AI improvement suggestion
- `POST /ai/feedback` - Submit feedback on suggestion
- `GET /ai/suggestions` - Get suggestion history

### Utility
- `GET /health` - Health check endpoint

## Setup Instructions

### Prerequisites
- Python 3.8 or higher
- pip package manager

### Installation

1. **Navigate to backend directory:**
   ```bash
   cd backend
   ```

2. **Create virtual environment:**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Environment Configuration:**
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` file with your configuration:
   ```env
   OPENAI_API_KEY=your_openai_api_key_here
   SECRET_KEY=your-super-secret-jwt-key
   DATABASE_URL=documents.db
   ```

5. **Run the server:**
   ```bash
   python main.py
   ```
   
   Or using uvicorn directly:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```

### Development Mode
For development with auto-reload:
```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## Configuration

### Environment Variables
- `OPENAI_API_KEY`: Your OpenAI API key (optional - runs in demo mode without it)
- `SECRET_KEY`: JWT signing secret (change in production!)
- `DATABASE_URL`: SQLite database file path
- `HOST`: Server host (default: 0.0.0.0)
- `PORT`: Server port (default: 8000)

### OpenAI Integration
To enable real AI suggestions:
1. Get an API key from [OpenAI Platform](https://platform.openai.com/)
2. Add it to your `.env` file
3. The API will automatically use real OpenAI responses

Without an API key, the system runs in demo mode with intelligent mock responses.

## Database Schema

### Users Table
- `id`: Unique user identifier (UUID)
- `email`: User email (unique)
- `password_hash`: Bcrypt hashed password
- `created_at`: Account creation timestamp

### Documents Table
- `id`: Unique document identifier (UUID)
- `user_id`: Foreign key to users table
- `title`: Document title
- `content`: Document content (text)
- `created_at`: Document creation timestamp
- `updated_at`: Last modification timestamp

### AI Suggestions Table
- `id`: Unique suggestion identifier (UUID)
- `user_id`: Foreign key to users table
- `document_id`: Foreign key to documents table (optional)
- `original_text`: Original text that was improved
- `suggested_text`: AI-generated improvement
- `context`: User-provided context for the suggestion
- `accepted`: Whether user accepted the suggestion
- `created_at`: Suggestion timestamp

## API Documentation

Once the server is running, visit:
- **Interactive API Docs**: http://localhost:8000/docs
- **ReDoc Documentation**: http://localhost:8000/redoc

## Security Features

### Authentication
- JWT tokens with configurable expiration
- Bcrypt password hashing with salt
- Bearer token authentication for protected endpoints

### Data Protection
- User data isolation (users can only access their own data)
- SQL injection protection through parameterized queries
- CORS configuration for frontend integration

### API Security
- Input validation using Pydantic models
- Error handling without sensitive information exposure
- Rate limiting ready (can be added with slowapi)

## Error Handling

The API includes comprehensive error handling:
- **400 Bad Request**: Invalid input data
- **401 Unauthorized**: Invalid or missing authentication
- **404 Not Found**: Resource doesn't exist or user doesn't have access
- **500 Internal Server Error**: Server-side errors (with safe error messages)

## Performance Considerations

### Database Optimization
- Indexed foreign keys for fast queries
- Efficient query patterns
- Connection pooling ready for production

### Scalability
- Stateless design with JWT tokens
- Database-agnostic design (easy to switch to PostgreSQL)
- Async/await support for high concurrency

## Production Deployment

### Security Checklist
- [ ] Change `SECRET_KEY` to a strong, random value
- [ ] Use HTTPS in production
- [ ] Configure proper CORS origins
- [ ] Set up proper logging
- [ ] Use environment variables for all secrets
- [ ] Consider rate limiting
- [ ] Set up database backups

### Deployment Options
- **Docker**: Containerized deployment
- **Cloud Platforms**: AWS, GCP, Azure
- **VPS**: Traditional server deployment
- **Serverless**: AWS Lambda, Vercel, etc.

## Integration with Frontend

The backend is designed to work seamlessly with the React frontend:

1. **CORS Configuration**: Allows requests from common development ports
2. **JWT Authentication**: Frontend stores token and includes in requests
3. **RESTful API**: Standard HTTP methods and status codes
4. **JSON Communication**: All requests and responses use JSON

### Frontend Integration Example
```javascript
// Login
const response = await fetch('http://localhost:8000/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});
const { access_token } = await response.json();

// Authenticated request
const documents = await fetch('http://localhost:8000/documents', {
  headers: { 'Authorization': `Bearer ${access_token}` }
});
```

## Testing

The API includes comprehensive error handling and validation. For testing:

1. **Manual Testing**: Use the interactive docs at `/docs`
2. **Unit Tests**: Can be added using pytest
3. **Integration Tests**: Test full workflows
4. **Load Testing**: Use tools like Apache Bench or Locust

## Contributing

1. Follow PEP 8 style guidelines
2. Add type hints to all functions
3. Include docstrings for complex functions
4. Test all new endpoints
5. Update documentation for API changes

This backend provides a solid foundation for the AI document editor with room for future enhancements like real-time collaboration, advanced AI features, and enterprise integrations.