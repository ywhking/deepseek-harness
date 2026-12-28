/**
 * Convert harness messages and stream blocks into Langfuse's supported message format.
 * @module @deepseek-ai/dsh-langfuse/format
 */

import type {
  AssistantMessage,
  ContentBlock,
  DeveloperMessage,
  GenerateOptions,
  SystemMessage,
  ToolResultMessage,
  UserMessage,
} from '@deepseek-ai/dsh-llm'

/** One text content part in a Langfuse user message. */
export interface LangfuseTextPart {
  type: 'text'
  text: string
}

/** One requested tool call in a Langfuse assistant message. */
export interface LangfuseToolCall {
  id: string
  name: string
  arguments: string
}

/** One thinking segment in a Langfuse assistant message. */
export interface LangfuseThinking {
  type: 'thinking'
  content: string
}

/** Assistant message output or history entry. */
export interface LangfuseAssistantMessage {
  role: 'assistant'
  content?: string
  thinking?: LangfuseThinking[]
  tool_calls?: LangfuseToolCall[]
}

/** Message accepted by Langfuse trace formatters. */
export type LangfuseMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: LangfuseTextPart[] }
  | LangfuseAssistantMessage
  | { role: 'tool'; tool_call_id: string; content: string }

function unsupported(type: string): string {
  return `[unsupported content block: ${type}]`
}

function blockText(block: ContentBlock): string {
  switch (block.type) {
    case 'text':
    case 'reasoning':
      return block.text
    case 'image': {
      const name = block.attachment.name === undefined ? '' : ` "${block.attachment.name}"`
      return `[image${name} id=${block.attachment.attachmentId} ${block.attachment.mediaType} `
        + `${block.attachment.width}x${block.attachment.height} ${block.attachment.bytes} bytes]`
    }
    case 'file':
      return `[file "${block.attachment.name}" id=${block.attachment.attachmentId} ${block.attachment.bytes} bytes]`
    case 'tool-call':
      return `[tool call: ${block.name}]`
    case 'tool-addition':
      return `Tool added: ${block.toolName}`
    case 'tool-removal':
      return `Tool removed: ${block.toolName}`
    default:
      return unsupported((block as { type: string }).type)
  }
}

function developerText(block: ContentBlock): string {
  switch (block.type) {
    case 'tool-addition':
      return `Tool added: ${block.toolName}`
    case 'tool-removal':
      return `Tool removed: ${block.toolName}`
    default:
      return blockText(block)
  }
}

/**
 * Convert user-visible content blocks into Langfuse text parts.
 * @param blocks - harness content blocks.
 * @returns Langfuse user content parts with placeholders for non-text blocks.
 */
export function formatUserContent(blocks: readonly ContentBlock[]): LangfuseTextPart[] {
  return blocks.map(block => ({ type: 'text', text: blockText(block) }))
}

/**
 * Convert assembled assistant blocks into a Langfuse assistant message.
 * @param blocks - assembled assistant content blocks in stream order.
 * @returns the Langfuse assistant message, or undefined when no visible content exists.
 */
export function formatAssistantMessage(blocks: readonly ContentBlock[]): LangfuseAssistantMessage | undefined {
  const contentParts: string[] = []
  const thinking: LangfuseThinking[] = []
  const toolCalls: LangfuseToolCall[] = []
  for (const block of blocks) {
    switch (block.type) {
      case 'text':
        if (block.text !== '') contentParts.push(block.text)
        break
      case 'reasoning':
        if (block.text !== '') thinking.push({ type: 'thinking', content: block.text })
        break
      case 'tool-call':
        toolCalls.push({ id: block.id, name: block.name, arguments: block.arguments })
        break
      default:
        contentParts.push(blockText(block))
        break
    }
  }
  const content = contentParts.join('')
  if (content === '' && thinking.length === 0 && toolCalls.length === 0) return undefined
  return {
    role: 'assistant',
    ...content === '' ? {} : { content },
    ...thinking.length === 0 ? {} : { thinking },
    ...toolCalls.length === 0 ? {} : { tool_calls: toolCalls },
  }
}

/**
 * Convert tool result blocks into the string content of a Langfuse tool message.
 * @param blocks - model-facing tool result content blocks.
 * @returns concatenated text and placeholders.
 */
export function formatToolResultContent(blocks: readonly ContentBlock[]): string {
  return blocks.map(blockText).join('')
}

/**
 * Convert one user message into a Langfuse user message.
 * @param message - harness user message content.
 * @returns role-labelled Langfuse user message.
 */
export function formatUserMessage(message: Pick<UserMessage, 'content'>): Extract<LangfuseMessage, { role: 'user' }> {
  return { role: 'user', content: formatUserContent(message.content) }
}

function formatSystem(message: SystemMessage): LangfuseMessage {
  return { role: 'system', content: message.content.map(blockText).join('') }
}

function formatDeveloper(message: DeveloperMessage): LangfuseMessage {
  return { role: 'system', content: message.content.map(developerText).join('\n') }
}

function formatAssistantHistory(message: AssistantMessage): LangfuseMessage {
  return formatAssistantMessage(message.content) ?? { role: 'assistant' }
}

function formatTool(message: ToolResultMessage): LangfuseMessage {
  return { role: 'tool', tool_call_id: message.toolCallId, content: formatToolResultContent(message.content) }
}

/**
 * Convert one complete model request into Langfuse messages.
 * @param options - request messages and optional one-shot system prompt.
 * @returns Langfuse-compatible messages in request order.
 */
export function formatRequestMessages(
  options: Pick<GenerateOptions, 'messages' | 'system'>,
): LangfuseMessage[] {
  const messages: LangfuseMessage[] = []
  if (options.system !== undefined) messages.push({ role: 'system', content: options.system })
  for (const message of options.messages) {
    switch (message.role) {
      case 'system':
        messages.push(formatSystem(message))
        break
      case 'developer':
        messages.push(formatDeveloper(message))
        break
      case 'user':
        messages.push(formatUserMessage(message))
        break
      case 'assistant':
        messages.push(formatAssistantHistory(message))
        break
      case 'tool':
        messages.push(formatTool(message))
        break
    }
  }
  return messages
}
