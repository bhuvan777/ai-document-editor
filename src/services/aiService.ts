export class AIService {
  private apiKey: string;
  private baseUrl = 'https://api.openai.com/v1';

  constructor() {
    // In a real application, this should come from environment variables
    // For demo purposes, we'll simulate the API response
    this.apiKey = process.env.OPENAI_API_KEY || 'demo-key';
  }

  async getSuggestion(text: string, context?: string): Promise<string> {
    // For demo purposes, we'll simulate an AI response
    // In production, replace this with actual OpenAI API call
    
    return new Promise((resolve) => {
      setTimeout(() => {
        const suggestions = this.generateMockSuggestion(text, context);
        resolve(suggestions);
      }, 1500); // Simulate API delay
    });
  }

  private generateMockSuggestion(text: string, context?: string): string {
    // Mock AI suggestions based on common improvements
    const improvements = [
      // Grammar improvements
      {
        pattern: /\bthere\s+is\s+(\w+)/gi,
        replacement: (match: string, word: string) => `${word} exists`
      },
      // Clarity improvements
      {
        pattern: /\bvery\s+(\w+)/gi,
        replacement: (match: string, adjective: string) => {
          const intensifiers: { [key: string]: string } = {
            good: 'excellent',
            bad: 'terrible',
            big: 'enormous',
            small: 'tiny',
            important: 'crucial',
            nice: 'wonderful'
          };
          return intensifiers[adjective.toLowerCase()] || `extremely ${adjective}`;
        }
      }
    ];

    let improvedText = text;

    // Apply context-specific improvements
    if (context) {
      if (context.toLowerCase().includes('formal')) {
        improvedText = improvedText
          .replace(/don't/g, 'do not')
          .replace(/can't/g, 'cannot')
          .replace(/won't/g, 'will not')
          .replace(/\bi'm\b/gi, 'I am')
          .replace(/\byou're\b/gi, 'you are');
      } else if (context.toLowerCase().includes('simpl')) {
        improvedText = improvedText
          .replace(/utilize/g, 'use')
          .replace(/facilitate/g, 'help')
          .replace(/commence/g, 'start')
          .replace(/endeavor/g, 'try');
      }
    }

    // Apply general improvements
    improvements.forEach(improvement => {
      if (typeof improvement.replacement === 'function') {
        improvedText = improvedText.replace(improvement.pattern, improvement.replacement);
      }
    });

    // Add some stylistic improvements
    if (improvedText.length > 50) {
      // Break long sentences
      improvedText = improvedText.replace(/,\s*and\s+/g, '. Additionally, ');
    }

    // Ensure the text is actually different
    if (improvedText === text) {
      // Provide a generic improvement
      const sentences = text.split('. ');
      if (sentences.length > 1) {
        improvedText = sentences.map(sentence => {
          if (sentence.length > 20 && !sentence.includes('Furthermore') && !sentence.includes('Moreover')) {
            return 'Furthermore, ' + sentence.toLowerCase();
          }
          return sentence;
        }).join('. ');
      } else {
        improvedText = `${text} This statement could benefit from additional context and supporting details to enhance clarity and engagement.`;
      }
    }

    return improvedText;
  }

  // Method for actual OpenAI API integration (commented out for demo)
  /*
  private async callOpenAI(text: string, context?: string): Promise<string> {
    const prompt = context 
      ? `Please improve the following text with this context: "${context}"\n\nText: "${text}"`
      : `Please improve the following text for grammar, clarity, and style:\n\n"${text}"`;

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            {
              role: 'system',
              content: 'You are a helpful writing assistant. Improve the given text while maintaining its original meaning and tone unless specifically instructed otherwise.'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          max_tokens: 500,
          temperature: 0.7
        })
      });

      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.statusText}`);
      }

      const data = await response.json();
      return data.choices[0].message.content.trim();
    } catch (error) {
      console.error('Error calling OpenAI API:', error);
      throw new Error('Failed to get AI suggestion. Please check your API key and try again.');
    }
  }
  */
}