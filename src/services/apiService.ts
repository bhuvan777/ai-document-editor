const API_BASE_URL = 'http://localhost:8000';

interface Document {
  id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface DocumentCreate {
  title: string;
  content: string;
}

interface DocumentUpdate {
  title?: string;
  content?: string;
}

interface AISuggestionRequest {
  text: string;
  context?: string;
  document_id?: string;
}

interface AISuggestionResponse {
  id: string;
  original_text: string;
  suggested_text: string;
  context?: string;
  timestamp: string;
}

interface ApplyChangeRequest {
  document_id: string;
  suggestion_id: string;
  original_text: string;
}

class ApiService {
  private getHeaders(): HeadersInit {
    return {
      'Content-Type': 'application/json',
    };
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: 'Unknown error' }));
      throw new Error(errorData.detail || `HTTP ${response.status}`);
    }
    return response.json();
  }

  // Document methods
  async createDocument(document: DocumentCreate): Promise<Document> {
    const response = await fetch(`${API_BASE_URL}/documents`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(document),
    });

    return this.handleResponse(response);
  }

  async getDocuments(): Promise<Document[]> {
    const response = await fetch(`${API_BASE_URL}/documents`, {
      headers: this.getHeaders(),
    });

    return this.handleResponse(response);
  }

  async getDocument(id: string): Promise<Document> {
    const response = await fetch(`${API_BASE_URL}/documents/${id}`, {
      headers: this.getHeaders(),
    });

    return this.handleResponse(response);
  }

  async updateDocument(id: string, updates: DocumentUpdate): Promise<Document> {
    const response = await fetch(`${API_BASE_URL}/documents/${id}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: JSON.stringify(updates),
    });

    return this.handleResponse(response);
  }

  async deleteDocument(id: string): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/documents/${id}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });

    return this.handleResponse(response);
  }

  async uploadHtmlDocument(file: File): Promise<{ id: string; title: string; message: string; content: string }> {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/documents/upload-html`, {
      method: 'POST',
      body: formData,
    });

    return this.handleResponse(response);
  }

  // AI suggestion methods
  async getAISuggestion(request: AISuggestionRequest): Promise<AISuggestionResponse> {
    const response = await fetch(`${API_BASE_URL}/ai/suggest`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });

    return this.handleResponse(response);
  }

  async submitAIFeedback(suggestionId: string, accepted: boolean): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/ai/feedback`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        suggestion_id: suggestionId,
        accepted,
      }),
    });

    return this.handleResponse(response);
  }

  async getAISuggestions(): Promise<AISuggestionResponse[]> {
    const response = await fetch(`${API_BASE_URL}/ai/suggestions`, {
      headers: this.getHeaders(),
    });

    return this.handleResponse(response);
  }

  async applyChangeWithPosition(request: ApplyChangeRequest): Promise<{ message: string; new_content: string }> {
    const response = await fetch(`${API_BASE_URL}/ai/apply-change`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(request),
    });

    return this.handleResponse(response);
  }

  // Health check
  async healthCheck(): Promise<{ status: string; timestamp: string }> {
    const response = await fetch(`${API_BASE_URL}/health`);
    return this.handleResponse(response);
  }
}

export const apiService = new ApiService();
export type { Document, DocumentCreate, DocumentUpdate, AISuggestionRequest, AISuggestionResponse, ApplyChangeRequest };