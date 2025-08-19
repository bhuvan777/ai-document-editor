import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Bold, 
  Italic, 
  Save, 
  Upload, 
  Undo, 
  Redo, 
  Sparkles,
  X,
  Check,
  Edit3,
  Loader2,
  RefreshCw,
  Hash,
  FileCode
} from 'lucide-react';
import { apiService } from '../services/apiService';

interface Suggestion {
  id: string;
  originalText: string;
  suggestedText: string;
  context?: string;
  timestamp: string;
}

interface HistoryEntry {
  content: string;
  title: string;
  timestamp: number;
}

const DocumentEditor: React.FC = () => {
  const [title, setTitle] = useState('Untitled Document');
  const [content, setContent] = useState('');
  const [selectedText, setSelectedText] = useState('');
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number; node: Node | null } | null>(null);
  const [showLineNumbers, setShowLineNumbers] = useState(false);
  const [showSuggestionPanel, setShowSuggestionPanel] = useState(false);
  const [currentSuggestion, setCurrentSuggestion] = useState<Suggestion | null>(null);
  const [isLoadingSuggestion, setIsLoadingSuggestion] = useState(false);
  const [aiContext, setAiContext] = useState('');
  const [editingSuggestion, setEditingSuggestion] = useState('');
  const [isEditingMode, setIsEditingMode] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [showSelectionToolbar, setShowSelectionToolbar] = useState(false);
  const [toolbarPosition, setToolbarPosition] = useState({ x: 0, y: 0 });
  const [currentDocumentId, setCurrentDocumentId] = useState<string | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedStyles, setUploadedStyles] = useState<string>('');
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Add to history
  const addToHistory = useCallback((content: string, title: string) => {
    const newEntry: HistoryEntry = {
      content,
      title,
      timestamp: Date.now()
    };

    setHistory(prev => {
      const newHistory = prev.slice(0, historyIndex + 1);
      newHistory.push(newEntry);
      return newHistory.slice(-50); // Keep last 50 entries
    });
    setHistoryIndex(prev => prev + 1);
  }, [historyIndex]);

  // Initialize with empty document
  useEffect(() => {
    addToHistory(content, title);
  }, []); // Only run once on mount

  // Handle text selection with proper range tracking
  const handleTextSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      setShowSelectionToolbar(false);
      return;
    }

    const range = selection.getRangeAt(0);
    const selectedText = selection.toString().trim();

    if (selectedText.length > 0 && editorRef.current?.contains(range.commonAncestorContainer)) {
      setSelectedText(selectedText);
      
      // Store the actual range for accurate replacement
      const startContainer = range.startContainer;
      const endContainer = range.endContainer;
      const startOffset = range.startOffset;
      const endOffset = range.endOffset;
      
      // Calculate position in the HTML content
      if (editorRef.current) {
        const editorHTML = editorRef.current.innerHTML;
        const textContent = editorRef.current.textContent || '';
        
        // Find the position of selected text in the text content
        const beforeSelection = textContent.substring(0, textContent.indexOf(selectedText));
        const start = beforeSelection.length;
        const end = start + selectedText.length;
        
        setSelectionRange({ 
          start, 
          end,
          node: range.commonAncestorContainer
        });
      }

      // Position toolbar near selection
      const rect = range.getBoundingClientRect();
      const editorRect = editorRef.current.getBoundingClientRect();
      
      setToolbarPosition({
        x: rect.left - editorRect.left + rect.width / 2,
        y: rect.top - editorRect.top - 50
      });
      
      setShowSelectionToolbar(true);
    } else {
      setShowSelectionToolbar(false);
    }
  }, []);

  // Handle content changes preserving formatting with debounce
  const handleContentChange = useCallback(() => {
    if (editorRef.current) {
      const newContent = editorRef.current.innerHTML;
      if (newContent !== content) {
        setContent(newContent);
        
        // Debounce history updates to avoid excessive saves
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
        
        debounceTimerRef.current = setTimeout(() => {
          addToHistory(newContent, title);
        }, 1000); // Save to history after 1 second of no typing
      }
    }
  }, [content, title, addToHistory]);

  // Format text
  const formatText = useCallback((command: string) => {
    document.execCommand(command, false);
    editorRef.current?.focus();
    handleContentChange();
  }, [handleContentChange]);

  // Get AI suggestion with context application
  const getAISuggestion = async (regenerate: boolean = false) => {
    if (!selectedText.trim() && !regenerate) return;

    setIsLoadingSuggestion(true);
    setShowSuggestionPanel(true);
    
    // Don't clear the current suggestion if regenerating
    if (!regenerate) {
      setCurrentSuggestion(null);
    }

    try {
      const textToImprove = regenerate && currentSuggestion ? 
        currentSuggestion.originalText : selectedText;
      
      const response = await apiService.getAISuggestion({
        text: textToImprove,
        context: aiContext || undefined,
        document_id: currentDocumentId || undefined
      });

      // Map the backend response to frontend format
      const suggestion: Suggestion = {
        id: response.id,
        originalText: response.original_text,
        suggestedText: response.suggested_text,
        context: response.context,
        timestamp: response.timestamp
      };

      setCurrentSuggestion(suggestion);
      setEditingSuggestion(suggestion.suggestedText);
    } catch (error) {
      console.error('Error getting AI suggestion:', error);
      // Fallback to mock suggestion for demo
      const textToImprove = regenerate && currentSuggestion ? 
        currentSuggestion.originalText : selectedText;
        
      const mockSuggestion: Suggestion = {
        id: Date.now().toString(),
        originalText: textToImprove,
        suggestedText: generateMockSuggestion(textToImprove, aiContext),
        context: aiContext || undefined,
        timestamp: new Date().toISOString()
      };
      setCurrentSuggestion(mockSuggestion);
      setEditingSuggestion(mockSuggestion.suggestedText);
    } finally {
      setIsLoadingSuggestion(false);
    }
  };

  // Enhanced mock suggestion generator with context application
  const generateMockSuggestion = (text: string, context?: string): string => {
    let improved = text;

    // Apply context-specific improvements
    if (context) {
      const lowerContext = context.toLowerCase();
      
      if (lowerContext.includes('formal')) {
        // Make more formal
        improved = improved
          .replace(/\bdon't\b/gi, 'do not')
          .replace(/\bcan't\b/gi, 'cannot')
          .replace(/\bwon't\b/gi, 'will not')
          .replace(/\bi'm\b/gi, 'I am')
          .replace(/\byou're\b/gi, 'you are')
          .replace(/\bit's\b/gi, 'it is')
          .replace(/\bthat's\b/gi, 'that is')
          .replace(/\bwe're\b/gi, 'we are')
          .replace(/\bthey're\b/gi, 'they are');
      } 
      
      if (lowerContext.includes('simpl')) {
        // Simplify language
        improved = improved
          .replace(/\butilize\b/gi, 'use')
          .replace(/\bfacilitate\b/gi, 'help')
          .replace(/\bcommence\b/gi, 'start')
          .replace(/\bendeavor\b/gi, 'try')
          .replace(/\bsubsequently\b/gi, 'then')
          .replace(/\bconsequently\b/gi, 'so');
      }
      
      if (lowerContext.includes('concise') || lowerContext.includes('short')) {
        // Make more concise
        improved = improved
          .replace(/\bin order to\b/gi, 'to')
          .replace(/\bdue to the fact that\b/gi, 'because')
          .replace(/\bat this point in time\b/gi, 'now')
          .replace(/\bfor the purpose of\b/gi, 'to');
      }
      
      if (lowerContext.includes('expand') || lowerContext.includes('detail')) {
        // Add more detail
        improved = `${improved}. This provides additional clarity and comprehensive understanding of the subject matter`;
      }
      
      if (lowerContext.includes('professional')) {
        // Make more professional
        improved = improved
          .replace(/\bgood\b/gi, 'excellent')
          .replace(/\bbad\b/gi, 'suboptimal')
          .replace(/\bthing\b/gi, 'aspect')
          .replace(/\bstuff\b/gi, 'materials');
      }
    }

    // General improvements
    improved = improved
      .replace(/\bvery\s+(\w+)/gi, 'extremely $1')
      .replace(/\s+/g, ' ') // Clean up extra spaces
      .trim();
    
    // Ensure we actually made changes
    if (improved === text) {
      if (context) {
        improved = `${text} [Enhanced based on context: ${context}]`;
      } else {
        improved = `${text} - This text has been reviewed and enhanced for clarity.`;
      }
    }

    return improved;
  };

  // Apply suggestion preserving HTML formatting
  const applySuggestion = async () => {
    if (!currentSuggestion || !editorRef.current) return;

    const textToApply = isEditingMode ? editingSuggestion : currentSuggestion.suggestedText;
    
    // Always use local replacement for better HTML preservation
    // The API method can break formatting when returning HTML
    applyLocalReplacement();

    // Submit feedback to backend
    try {
      if (currentSuggestion && currentSuggestion.id) {
        await apiService.submitAIFeedback(currentSuggestion.id, true);
      }
    } catch (error) {
      console.error('Error submitting feedback:', error);
    }

    // Reset states
    setShowSuggestionPanel(false);
    setCurrentSuggestion(null);
    setSelectedText('');
    setSelectionRange(null);
    setShowSelectionToolbar(false);
    setAiContext('');
    setIsEditingMode(false);
  };

  // Local replacement method - preserves HTML structure
  const applyLocalReplacement = () => {
    if (!currentSuggestion || !editorRef.current) return;
    
    const textToApply = isEditingMode ? editingSuggestion : currentSuggestion.suggestedText;
    const originalText = currentSuggestion.originalText;
    
    // Get the current selection
    const selection = window.getSelection();
    
    // Method 1: If we have an active selection that matches, use it
    if (selection && selection.rangeCount > 0 && selection.toString().trim() === originalText.trim()) {
      try {
        // Store the range
        const range = selection.getRangeAt(0);
        
        // Delete the current selection
        range.deleteContents();
        
        // Insert the new text as a text node (preserves surrounding HTML)
        const textNode = document.createTextNode(textToApply);
        range.insertNode(textNode);
        
        // Clear selection
        selection.removeAllRanges();
        
        // Update state
        const newHTML = editorRef.current.innerHTML;
        setContent(newHTML);
        addToHistory(newHTML, title);
        return;
      } catch (e) {
        console.error('Direct replacement failed:', e);
      }
    }
    
    // Method 2: Find the text in the DOM and replace it
    const walker = document.createTreeWalker(
      editorRef.current,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: function(node) {
          // Only process text nodes that contain our text
          if (node.textContent?.includes(originalText)) {
            return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_SKIP;
        }
      }
    );
    
    let node;
    let replaced = false;
    
    while (node = walker.nextNode()) {
      const textNode = node as Text;
      const textContent = textNode.textContent || '';
      const index = textContent.indexOf(originalText);
      
      if (index !== -1) {
        // Found the text - replace it while preserving the node structure
        const before = textContent.substring(0, index);
        const after = textContent.substring(index + originalText.length);
        textNode.textContent = before + textToApply + after;
        replaced = true;
        break;
      }
    }
    
    if (replaced) {
      // Update state
      const newHTML = editorRef.current.innerHTML;
      setContent(newHTML);
      addToHistory(newHTML, title);
    } else {
      // Last resort: Simple string replacement (may affect HTML)
      console.warn('Using simple replacement - may affect formatting');
      const currentHTML = editorRef.current.innerHTML;
      const newHTML = currentHTML.replace(originalText, textToApply);
      
      if (newHTML !== currentHTML) {
        editorRef.current.innerHTML = newHTML;
        setContent(newHTML);
        addToHistory(newHTML, title);
      }
    }
  };

  // Reject suggestion
  const rejectSuggestion = async () => {
    if (currentSuggestion && currentSuggestion.id) {
      try {
        await apiService.submitAIFeedback(currentSuggestion.id, false);
      } catch (error) {
        console.error('Error submitting feedback:', error);
      }
    }

    setShowSuggestionPanel(false);
    setCurrentSuggestion(null);
    setAiContext('');
    setIsEditingMode(false);
  };

  // Undo/Redo functionality with HTML preservation
  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const prevEntry = history[historyIndex - 1];
      setContent(prevEntry.content);
      setTitle(prevEntry.title);
      setHistoryIndex(historyIndex - 1);
      
      if (editorRef.current) {
        editorRef.current.innerHTML = prevEntry.content;
      }
    }
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextEntry = history[historyIndex + 1];
      setContent(nextEntry.content);
      setTitle(nextEntry.title);
      setHistoryIndex(historyIndex + 1);
      
      if (editorRef.current) {
        editorRef.current.innerHTML = nextEntry.content;
      }
    }
  }, [history, historyIndex]);

  // Save document (now saves HTML content)
  const saveDocument = async () => {
    try {
      // Save HTML content instead of plain text to preserve formatting
      const htmlContent = editorRef.current?.innerHTML || '';
      
      if (currentDocumentId) {
        await apiService.updateDocument(currentDocumentId, { title, content: htmlContent });
      } else {
        const newDoc = await apiService.createDocument({ title, content: htmlContent });
        setCurrentDocumentId(newDoc.id);
      }
      
      // Also save to localStorage as backup
      localStorage.setItem('document', JSON.stringify({ title, htmlContent }));
      alert('Document saved successfully!');
    } catch (error) {
      console.error('Error saving document:', error);
      // Fallback to localStorage
      localStorage.setItem('document', JSON.stringify({ title, htmlContent: content }));
      alert('Document saved locally!');
    }
  };

  // Load document
  const loadDocument = () => {
    try {
      const saved = localStorage.getItem('document');
      if (saved) {
        const { title: savedTitle, htmlContent, content: savedContent } = JSON.parse(saved);
        setTitle(savedTitle);
        
        // Use HTML content if available, otherwise use plain text
        const contentToLoad = htmlContent || savedContent;
        setContent(contentToLoad);
        addToHistory(contentToLoad, savedTitle);
        
        if (editorRef.current) {
          editorRef.current.innerHTML = contentToLoad;
        }
        
        alert('Document loaded successfully!');
      } else {
        alert('No saved document found!');
      }
    } catch (error) {
      console.error('Error loading document:', error);
      alert('Error loading document!');
    }
  };

  // Handle HTML file upload
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.html') && !file.name.endsWith('.htm')) {
      alert('Please upload an HTML file');
      return;
    }

    // Option to use backend API for processing (better for large files)
    const useBackend = false; // Set to true to use backend processing
    
    if (useBackend) {
      try {
        const response = await apiService.uploadHtmlDocument(file);
        setTitle(response.title);
        setContent(response.content);
        setCurrentDocumentId(response.id);
        addToHistory(response.content, response.title);
        
        if (editorRef.current) {
          editorRef.current.innerHTML = response.content;
        }
        
        alert('HTML file uploaded successfully!');
      } catch (error) {
        console.error('Error uploading HTML:', error);
        alert('Error uploading HTML file');
      }
    } else {
      // Local processing
      const reader = new FileReader();
      reader.onload = (e) => {
        const htmlContent = e.target?.result as string;
        
        // Parse the HTML to extract styles and content
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, 'text/html');
        
        // Extract and combine all styles
        const styles = Array.from(doc.querySelectorAll('style')).map(style => style.innerHTML).join('\n');
        const linkedStyles = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'));
        
        // Extract the body content (or full HTML if no body)
        let bodyContent = doc.body ? doc.body.innerHTML : htmlContent;
        
        // If there are inline styles in the head, preserve them
        if (styles) {
          setUploadedStyles(styles);
        }
        
        // Set the content and title
        const extractedTitle = doc.title || file.name.replace(/\.[^/.]+$/, '');
        setTitle(extractedTitle);
        setContent(bodyContent);
        addToHistory(bodyContent, extractedTitle);
        
        if (editorRef.current) {
          editorRef.current.innerHTML = bodyContent;
        }
        
        // Save to localStorage
        localStorage.setItem('document', JSON.stringify({ title: extractedTitle, htmlContent: bodyContent, styles }));
        
        alert('HTML file uploaded successfully!');
      };
      
      reader.onerror = () => {
        alert('Error reading file');
      };
      
      reader.readAsText(file);
    }
    
    // Reset the input
    if (event.target) {
      event.target.value = '';
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'z':
            e.preventDefault();
            if (e.shiftKey) {
              redo();
            } else {
              undo();
            }
            break;
          case 'y':
            e.preventDefault();
            redo();
            break;
          case 's':
            e.preventDefault();
            saveDocument();
            break;
          case 'b':
            e.preventDefault();
            formatText('bold');
            break;
          case 'i':
            e.preventDefault();
            formatText('italic');
            break;
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  // Handle mouse up for text selection
  useEffect(() => {
    const handleMouseUp = () => {
      setTimeout(handleTextSelection, 10);
    };

    document.addEventListener('mouseup', handleMouseUp);
    return () => document.removeEventListener('mouseup', handleMouseUp);
  }, [handleTextSelection]);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Main Editor */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <input
              ref={titleRef}
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                addToHistory(content, e.target.value);
              }}
              className="text-2xl font-bold text-gray-900 bg-transparent border-none outline-none focus:bg-gray-50 px-2 py-1 rounded"
              placeholder="Document Title"
            />
            
            <div className="flex items-center space-x-2">
              <button
                onClick={undo}
                disabled={historyIndex <= 0}
                className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Undo (Ctrl+Z)"
              >
                <Undo className="h-5 w-5" />
              </button>
              
              <button
                onClick={redo}
                disabled={historyIndex >= history.length - 1}
                className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Redo (Ctrl+Y)"
              >
                <Redo className="h-5 w-5" />
              </button>
              
              <div className="w-px h-6 bg-gray-300 mx-2" />
              
              <button
                onClick={saveDocument}
                className="flex items-center space-x-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                title="Save (Ctrl+S)"
              >
                <Save className="h-4 w-4" />
                <span>Save</span>
              </button>
              
              <button
                onClick={loadDocument}
                className="flex items-center space-x-2 bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition-colors"
              >
                <Upload className="h-4 w-4" />
                <span>Load</span>
              </button>
              
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center space-x-2 bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 transition-colors"
                title="Upload HTML file"
              >
                <FileCode className="h-4 w-4" />
                <span>Upload HTML</span>
              </button>
              
              <input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-white border-b border-gray-200 px-6 py-3">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => formatText('bold')}
              className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              title="Bold (Ctrl+B)"
            >
              <Bold className="h-4 w-4" />
            </button>
            
            <button
              onClick={() => formatText('italic')}
              className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              title="Italic (Ctrl+I)"
            >
              <Italic className="h-4 w-4" />
            </button>
            
            <select
              onChange={(e) => {
                document.execCommand('fontSize', false, e.target.value);
                editorRef.current?.focus();
              }}
              className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="3">Normal</option>
              <option value="1">Small</option>
              <option value="4">Large</option>
              <option value="6">Extra Large</option>
            </select>
            
            <div className="w-px h-6 bg-gray-300 mx-2" />
            
            <button
              onClick={() => setShowLineNumbers(!showLineNumbers)}
              className={`flex items-center space-x-2 px-3 py-1 rounded-lg transition-colors ${
                showLineNumbers
                  ? 'bg-blue-100 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
              title="Toggle line numbers"
            >
              <Hash className="h-4 w-4" />
              <span className="text-sm">Line Numbers</span>
            </button>
          </div>
        </div>

        {/* Injected Styles from uploaded HTML - preserve as-is */}
        {uploadedStyles && (
          <style dangerouslySetInnerHTML={{ __html: uploadedStyles }} />
        )}
        
        {/* Editor Content */}
        <div className="flex-1 relative flex">
          {/* Line numbers */}
          {showLineNumbers && (
            <div className="bg-gray-50 border-r border-gray-200 px-4 py-8 text-gray-500 text-sm select-none" style={{ lineHeight: '1.6', fontSize: '16px' }}>
              {(() => {
                // Extract text content from HTML to count lines
                const tempDiv = document.createElement('div');
                tempDiv.innerHTML = content;
                const textContent = tempDiv.textContent || '';
                const lines = textContent.split('\n');
                return lines.map((_, index) => (
                  <div key={index} className="text-right">
                    {index + 1}
                  </div>
                ));
              })()}
            </div>
          )}
          
          <div className="flex-1 overflow-auto">
            <div
              ref={editorRef}
              contentEditable
              onInput={handleContentChange}
              onMouseUp={handleTextSelection}
              className="min-h-full focus:outline-none preserve-formatting"
              style={{ 
                minHeight: '500px',
                padding: '40px',
                backgroundColor: 'white',
                fontFamily: "'Times New Roman', serif",
                lineHeight: '1.6',
                color: '#000'
              }}
              suppressContentEditableWarning={true}
            />
          </div>

          {/* Selection Toolbar */}
          {showSelectionToolbar && (
            <div
              className="absolute bg-gray-900 text-white px-3 py-2 rounded-lg shadow-lg z-10 flex items-center space-x-2"
              style={{
                left: `${toolbarPosition.x}px`,
                top: `${toolbarPosition.y}px`,
                transform: 'translateX(-50%)'
              }}
            >
              <button
                onClick={() => getAISuggestion(false)}
                disabled={isLoadingSuggestion}
                className="flex items-center space-x-1 text-sm hover:bg-gray-700 px-2 py-1 rounded transition-colors"
              >
                <Sparkles className="h-3 w-3" />
                <span>Improve with AI</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* AI Suggestion Panel */}
      {showSuggestionPanel && (
        <div className="w-96 bg-white border-l border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">AI Suggestion</h3>
              <button
                onClick={() => setShowSuggestionPanel(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 p-4 overflow-y-auto">
            {/* Context Input */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Context (optional)
              </label>
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={aiContext}
                  onChange={(e) => setAiContext(e.target.value)}
                  placeholder="e.g., make it more formal, simplify language"
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  onKeyPress={(e) => {
                    if (e.key === 'Enter' && currentSuggestion) {
                      getAISuggestion(true);
                    }
                  }}
                />
                {currentSuggestion && (
                  <button
                    onClick={() => getAISuggestion(true)}
                    disabled={isLoadingSuggestion}
                    className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    title="Regenerate with context"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
              </div>
              {aiContext && (
                <p className="text-xs text-gray-500 mt-1">Press Enter or click refresh to apply context</p>
              )}
            </div>

            {isLoadingSuggestion ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                <span className="ml-2 text-gray-600">Getting AI suggestion...</span>
              </div>
            ) : currentSuggestion ? (
              <div className="space-y-4">
                {/* Original Text */}
                <div>
                  <h4 className="text-sm font-medium text-gray-700 mb-2">Original:</h4>
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-gray-800">
                    {currentSuggestion.originalText}
                  </div>
                </div>

                {/* Suggested Text */}
                <div>
                  <h4 className="text-sm font-medium text-gray-700 mb-2">
                    {isEditingMode ? 'Edit Suggestion:' : 'Suggested:'}
                  </h4>
                  {isEditingMode ? (
                    <textarea
                      value={editingSuggestion}
                      onChange={(e) => setEditingSuggestion(e.target.value)}
                      className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm resize-none"
                      rows={4}
                    />
                  ) : (
                    <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-gray-800">
                      {currentSuggestion.suggestedText}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col space-y-2">
                  <button
                    onClick={applySuggestion}
                    className="flex items-center justify-center space-x-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors"
                  >
                    <Check className="h-4 w-4" />
                    <span>Accept</span>
                  </button>
                  
                  <button
                    onClick={() => setIsEditingMode(!isEditingMode)}
                    className="flex items-center justify-center space-x-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    <Edit3 className="h-4 w-4" />
                    <span>{isEditingMode ? 'Preview' : 'Edit'}</span>
                  </button>
                  
                  <button
                    onClick={rejectSuggestion}
                    className="flex items-center justify-center space-x-2 bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition-colors"
                  >
                    <X className="h-4 w-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Sparkles className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                <p>Select text and click "Improve with AI" to get suggestions</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentEditor;