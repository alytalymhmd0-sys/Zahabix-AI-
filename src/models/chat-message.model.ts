export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
}
