import { brandString } from '@deepseek-ai/dsh-brand'
import type { AttachmentId } from '@deepseek-ai/dsh-attachment'
import {
  createAssistantMessage,
  createDeveloperMessage,
  createSystemMessage,
  createToolResultMessage,
  createUserMessage,
  type ContentBlock,
  type RequestUserInput,
  type ToolCallId,
} from '@deepseek-ai/dsh-llm'
import { describe, expect, it } from 'vitest'
import {
  formatAssistantMessage,
  formatRequestMessages,
  formatToolResultContent,
  formatUserContent,
  formatUserMessage,
} from '../src/format.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface ContentBlockMap {
    custom: { type: 'custom'; value: number }
  }
}

const imageBlock: ContentBlock = {
  type: 'image',
  attachment: {
    attachmentId: brandString<AttachmentId>('att-1'),
    mediaType: 'image/png',
    bytes: 30,
    width: 10,
    height: 20,
    name: 'shot.png',
  },
}
const unnamedImage: ContentBlock = {
  type: 'image',
  attachment: {
    attachmentId: brandString<AttachmentId>('att-3'),
    mediaType: 'image/jpeg',
    bytes: 8,
    width: 2,
    height: 3,
  },
}
const fileBlock: ContentBlock = {
  type: 'file',
  attachment: { attachmentId: brandString<AttachmentId>('att-2'), name: 'a.txt', bytes: 12 },
}
const unknownBlock: ContentBlock = { type: 'custom', value: 1 }

describe('Langfuse message conversion', () => {
  it('formats user content blocks with placeholders for non-text blocks', () => {
    expect(formatUserContent([
      { type: 'text', text: 'hello ' },
      imageBlock,
      unnamedImage,
      fileBlock,
      unknownBlock,
      { type: 'tool-call', id: brandString<ToolCallId>('call-x'), name: 'read', arguments: '{}' },
      { type: 'tool-addition', toolName: 'read' },
      { type: 'tool-removal', toolName: 'write' },
    ])).toEqual([
      { type: 'text', text: 'hello ' },
      { type: 'text', text: '[image "shot.png" id=att-1 image/png 10x20 30 bytes]' },
      { type: 'text', text: '[image id=att-3 image/jpeg 2x3 8 bytes]' },
      { type: 'text', text: '[file "a.txt" id=att-2 12 bytes]' },
      { type: 'text', text: '[unsupported content block: custom]' },
      { type: 'text', text: '[tool call: read]' },
      { type: 'text', text: 'Tool added: read' },
      { type: 'text', text: 'Tool removed: write' },
    ])
  })

  it('formats assistant messages with thinking and tool calls', () => {
    expect(formatAssistantMessage([
      { type: 'reasoning', text: 'think first' },
      { type: 'reasoning', text: '' },
      { type: 'text', text: 'I will ' },
      { type: 'text', text: 'answer.' },
      { type: 'tool-call', id: brandString<ToolCallId>('call-1'), name: 'read', arguments: '{"path":"a"}' },
    ])).toEqual({
      role: 'assistant',
      content: 'I will answer.',
      thinking: [{ type: 'thinking', content: 'think first' }],
      tool_calls: [{ id: 'call-1', name: 'read', arguments: '{"path":"a"}' }],
    })
    expect(formatAssistantMessage([])).toBeUndefined()
    expect(formatAssistantMessage([{ type: 'text', text: '' }, { type: 'reasoning', text: '' }])).toBeUndefined()
    expect(formatAssistantMessage([unknownBlock])).toEqual({ role: 'assistant', content: '[unsupported content block: custom]' })
  })

  it('formats tool result content by concatenating block text and placeholders', () => {
    expect(formatToolResultContent([
      { type: 'text', text: 'first ' },
      imageBlock,
      { type: 'text', text: ' last' },
    ])).toBe('first [image "shot.png" id=att-1 image/png 10x20 30 bytes] last')
  })

  it('formats a user message', () => {
    expect(formatUserMessage({ content: [{ type: 'text', text: 'hi' }] }))
      .toEqual({ role: 'user', content: [{ type: 'text', text: 'hi' }] })
  })

  it('formats full request messages in order', () => {
    const input: RequestUserInput = { role: 'user', content: [{ type: 'text', text: 'plain' }] }
    const messages = formatRequestMessages({
      system: 'one-shot system',
      messages: [
        createSystemMessage('system text'),
        createDeveloperMessage({
          source: { kind: 'tool-registry' },
          content: [
            { type: 'tool-addition', toolName: 'read' },
            { type: 'tool-removal', toolName: 'write' },
            { type: 'text', text: 'note' },
          ],
        }),
        createUserMessage({ content: [{ type: 'text', text: 'user text' }], source: { kind: 'user' } }),
        createAssistantMessage({
          content: [
            { type: 'reasoning', text: 'plan' },
            { type: 'text', text: 'done' },
            { type: 'tool-call', id: brandString<ToolCallId>('call-2'), name: 'read', arguments: '{}' },
          ],
          source: { provider: 'mock', model: 'mock' },
        }),
        createToolResultMessage({
          callId: brandString<ToolCallId>('call-2'),
          content: [{ type: 'text', text: 'result' }],
          isError: false,
        }),
        input,
      ],
    })
    expect(messages).toEqual([
      { role: 'system', content: 'one-shot system' },
      { role: 'system', content: 'system text' },
      { role: 'system', content: 'Tool added: read\nTool removed: write\nnote' },
      { role: 'user', content: [{ type: 'text', text: 'user text' }] },
      {
        role: 'assistant',
        content: 'done',
        thinking: [{ type: 'thinking', content: 'plan' }],
        tool_calls: [{ id: 'call-2', name: 'read', arguments: '{}' }],
      },
      { role: 'tool', tool_call_id: 'call-2', content: 'result' },
      { role: 'user', content: [{ type: 'text', text: 'plain' }] },
    ])
  })

  it('keeps an empty assistant message in request history', () => {
    expect(formatRequestMessages({
      messages: [createAssistantMessage({ content: [], source: { provider: 'mock', model: 'mock' } })],
    })).toEqual([{ role: 'assistant' }])
  })
})
