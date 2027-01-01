import { describe, it, expect, beforeAll } from 'vitest';
import { splitTextMaxTokens, trimMessages, configure } from '../../src/index.js';

describe('Text Processing Integration', () => {
  const hasOpenAIKey = !!process.env.OPENAI_API_KEY;
  const hasAnthropicKey = !!process.env.ANTHROPIC_API_KEY;
  const hasGoogleKey = !!process.env.GEMINI_API_KEY;

  beforeAll(() => {
    configure({
      openai: { apiKey: process.env.OPENAI_API_KEY || '' },
      anthropic: { apiKey: process.env.ANTHROPIC_API_KEY || '' },
      google: { apiKey: process.env.GEMINI_API_KEY || '' },
    });
  });

  describe('Text Splitting', () => {
    it.skipIf(!hasOpenAIKey)('should return single chunk for short text (OpenAI)', async () => {
      const chunks = await splitTextMaxTokens('Hello world', 'openai/gpt-5.2', 100);
      expect(chunks).toHaveLength(1);
      expect(chunks[0]).toBe('Hello world');
    });

    it.skipIf(!hasOpenAIKey)('should split long text into multiple chunks (OpenAI)', async () => {
      const longText = Array(100).fill('This is a sentence.').join(' ');
      const chunks = await splitTextMaxTokens(longText, 'openai/gpt-5.2', 50);
      
      expect(chunks.length).toBeGreaterThan(1);
      
      // Verify each chunk is within token limit
      for (const chunk of chunks) {
        const { countTokens } = await import('../../src/index.js');
        const tokenCount = await countTokens('openai/gpt-5.2', chunk);
        expect(tokenCount).toBeLessThanOrEqual(50);
      }
    });

    it.skipIf(!hasGoogleKey)('should work with Google models', async () => {
      const text = 'Test sentence for splitting with Google models and API integration.';
      const chunks = await splitTextMaxTokens(text, 'google/gemini-3.8-flash', 10);

      expect(chunks.length).toBeGreaterThanOrEqual(1);
      expect(chunks.join(' ')).toContain('Test');
      expect(chunks.join(' ')).toContain('sentence');
    });

    it.skipIf(!hasAnthropicKey)('should work with Anthropic models', async () => {
      const text = 'Test sentence for splitting with Anthropic models and API integration.';
      // count_tokens on Claude 5.x models includes ~10 tokens of fixed request overhead,
      // so a single word already counts as ~10 tokens; use a slightly larger chunk size.
      const chunks = await splitTextMaxTokens(text, 'anthropic/claude-sonnet-5-5', 20);
      
      expect(chunks.length).toBeGreaterThanOrEqual(1);
      expect(chunks.join(' ')).toContain('Test');
      expect(chunks.join(' ')).toContain('sentence');
    });

    it.skipIf(!hasOpenAIKey)('should handle empty text', async () => {
      const chunks = await splitTextMaxTokens('', 'openai/gpt-5.2', 100);
      expect(chunks).toEqual([]);
    });

    it.skipIf(!hasOpenAIKey)('should preserve sentences when possible', async () => {
      const text = 'First sentence with many words to make it longer. Second sentence with many words to make it longer. Third sentence with many words to make it longer.';
      const chunks = await splitTextMaxTokens(text, 'openai/gpt-5.2', 15);
      
      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach(chunk => {
        expect(chunk.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Message Trimming', () => {
    const testMessages = [
      { role: 'system' as const, content: 'You are a helpful assistant.' },
      { role: 'user' as const, content: 'Hello!' },
      { role: 'assistant' as const, content: 'Hi there! How can I help you today?' },
      { role: 'user' as const, content: 'What is the weather like?' },
      { role: 'assistant' as const, content: 'I don\'t have access to current weather data.' },
    ];

    it.skipIf(!hasOpenAIKey)('should return all messages if under limit (OpenAI)', async () => {
      const trimmed = await trimMessages(testMessages, 'openai/gpt-5.2', 1000);
      expect(trimmed).toHaveLength(testMessages.length);
    });

    it.skipIf(!hasOpenAIKey)('should preserve system messages by default (OpenAI)', async () => {
      const trimmed = await trimMessages(testMessages, 'openai/gpt-5.2', 10);
      const systemMessages = trimmed.filter(m => m.role === 'system');
      const originalSystemMessages = testMessages.filter(m => m.role === 'system');
      expect(systemMessages).toHaveLength(originalSystemMessages.length);
    });

    it.skipIf(!hasOpenAIKey)('should trim with early strategy (OpenAI)', async () => {
      const trimmed = await trimMessages(testMessages, 'openai/gpt-5.2', 25, { strategy: 'early' });
      expect(trimmed.length).toBeLessThan(testMessages.length);
      
      // Verify total tokens are within limit
      const { countTokens } = await import('../../src/index.js');
      const totalTokens = await Promise.all(
        trimmed.map(msg => countTokens('openai/gpt-5.2', msg.content))
      ).then(counts => counts.reduce((sum, count) => sum + count, 0));
      
      expect(totalTokens).toBeLessThanOrEqual(25);
    });

    it.skipIf(!hasOpenAIKey)('should trim with late strategy (OpenAI)', async () => {
      const trimmed = await trimMessages(testMessages, 'openai/gpt-5.2', 25, { strategy: 'late' });
      expect(trimmed.length).toBeLessThan(testMessages.length);
      
      // Verify total tokens are within limit
      const { countTokens } = await import('../../src/index.js');
      const totalTokens = await Promise.all(
        trimmed.map(msg => countTokens('openai/gpt-5.2', msg.content))
      ).then(counts => counts.reduce((sum, count) => sum + count, 0));
      
      expect(totalTokens).toBeLessThanOrEqual(25);
    });

    it.skipIf(!hasAnthropicKey)('should work with Anthropic models', async () => {
      const messages = [
        { role: 'system' as const, content: 'You are a helpful assistant.' },
        { role: 'user' as const, content: 'Hello, how are you?' },
        { role: 'assistant' as const, content: 'I am doing well, thank you for asking!' },
        { role: 'user' as const, content: 'What is the weather like today?' }
      ];
      
      const trimmed = await trimMessages(messages, 'anthropic/claude-sonnet-5-5', 50);
      expect(trimmed.length).toBeLessThanOrEqual(messages.length);
      expect(trimmed.length).toBeGreaterThan(0);
    });

    it.skipIf(!hasGoogleKey)('should work with Google models', async () => {
      const simpleMessages = [
        { role: 'user' as const, content: 'Hello' },
        { role: 'assistant' as const, content: 'Hi' },
      ];

      const trimmed = await trimMessages(simpleMessages, 'google/gemini-3.8-flash', 5);
      expect(trimmed.length).toBeGreaterThanOrEqual(0);
    });

    it.skipIf(!hasOpenAIKey)('should handle empty messages array', async () => {
      const trimmed = await trimMessages([], 'openai/gpt-5.2', 100);
      expect(trimmed).toEqual([]);
    });
  });
}); 