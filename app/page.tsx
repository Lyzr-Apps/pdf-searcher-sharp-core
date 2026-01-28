'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Search,
  Upload,
  X,
  Menu,
  Plus,
  Settings,
  FileText,
  Trash2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Brain,
  AlertCircle,
} from 'lucide-react'
import { callAIAgent } from '@/lib/aiAgent'
import type { NormalizedAgentResponse } from '@/lib/aiAgent'
import {
  uploadAndTrainDocument,
  getDocuments,
  deleteDocuments,
  validateFile,
} from '@/lib/ragKnowledgeBase'
import type { RAGDocument } from '@/lib/ragKnowledgeBase'
import { cn } from '@/lib/utils'

// Agent and RAG IDs
const KNOWLEDGE_SEARCH_AGENT_ID = '697a05e8a5d355f8aa48ba3b'
const RAG_ID = '697a05d8115a3970d1743659'

// TypeScript interfaces from actual_response schema
interface Source {
  document_name?: string
  page?: number | string
  chunk_id?: string
}

interface KnowledgeSearchResult {
  answer: string
  sources: Source[]
  confidence: number
  related_documents: string[]
  summary: string
}

interface Message {
  id: string
  type: 'user' | 'assistant'
  content: string
  timestamp: string
  result?: KnowledgeSearchResult
  status?: 'success' | 'error'
}

interface ChatHistory {
  id: string
  title: string
  timestamp: string
  messages: Message[]
}

// Sub-components defined OUTSIDE Home() to prevent re-creation
function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center p-8">
      <div className="w-32 h-32 mb-6 rounded-full bg-gradient-to-br from-purple-500/20 to-indigo-500/20 flex items-center justify-center">
        <Brain className="w-16 h-16 text-purple-400" />
      </div>
      <h2 className="text-2xl font-semibold text-white mb-2">
        Welcome to Knowledge Search
      </h2>
      <p className="text-gray-400 max-w-md">
        Upload documents and start asking questions. Get intelligent answers with source citations.
      </p>
    </div>
  )
}

function UserMessage({ content }: { content: string }) {
  return (
    <div className="flex justify-end mb-4">
      <div className="max-w-[80%] bg-purple-600/20 border border-purple-500/30 rounded-2xl px-4 py-3">
        <p className="text-white text-sm">{content}</p>
      </div>
    </div>
  )
}

function AssistantMessage({
  message,
  onCitationClick,
}: {
  message: Message
  onCitationClick: (source: Source) => void
}) {
  const result = message.result

  if (message.status === 'error' || !result) {
    return (
      <div className="flex justify-start mb-4">
        <div className="max-w-[80%] bg-red-900/20 border border-red-500/30 rounded-2xl px-4 py-3">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
            <p className="text-red-200 text-sm">{result?.answer || message.content}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex justify-start mb-4">
      <Card className="max-w-[80%] bg-gray-800/50 border-gray-700">
        <CardContent className="p-4">
          <p className="text-white text-sm mb-3 leading-relaxed">{result.answer}</p>

          {result.sources && result.sources.length > 0 && (
            <div className="mt-4 pt-3 border-t border-gray-700">
              <p className="text-gray-400 text-xs font-medium mb-2">Sources:</p>
              <div className="flex flex-wrap gap-2">
                {result.sources.map((source, idx) => (
                  <Badge
                    key={idx}
                    variant="outline"
                    className="cursor-pointer bg-purple-900/30 border-purple-500/50 text-purple-200 hover:bg-purple-900/50 transition-colors"
                    onClick={() => onCitationClick(source)}
                  >
                    <FileText className="w-3 h-3 mr-1" />
                    {source.document_name || 'Unknown'}
                    {source.page && ` - Page ${source.page}`}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {result.confidence !== undefined && (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs text-gray-400">Confidence:</span>
              <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden max-w-[100px]">
                <div
                  className="h-full bg-gradient-to-r from-purple-500 to-indigo-500"
                  style={{ width: `${result.confidence * 100}%` }}
                />
              </div>
              <span className="text-xs text-gray-400">
                {Math.round(result.confidence * 100)}%
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function DocumentItem({
  doc,
  onDelete,
}: {
  doc: RAGDocument
  onDelete: (fileName: string) => void
}) {
  return (
    <div className="flex items-center justify-between p-3 rounded-lg bg-gray-800/30 hover:bg-gray-800/50 transition-colors group">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <FileText className="w-4 h-4 text-purple-400 flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-white truncate">{doc.fileName}</p>
          {doc.uploadedAt && (
            <p className="text-xs text-gray-500">
              {new Date(doc.uploadedAt).toLocaleDateString()}
            </p>
          )}
        </div>
      </div>
      <Button
        size="sm"
        variant="ghost"
        className="opacity-0 group-hover:opacity-100 transition-opacity text-red-400 hover:text-red-300 hover:bg-red-900/20"
        onClick={() => onDelete(doc.fileName)}
      >
        <Trash2 className="w-4 h-4" />
      </Button>
    </div>
  )
}

function ChatHistoryItem({
  chat,
  isActive,
  onClick,
}: {
  chat: ChatHistory
  isActive: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full text-left p-3 rounded-lg transition-colors',
        isActive
          ? 'bg-purple-600/30 border border-purple-500/50'
          : 'hover:bg-gray-800/50'
      )}
    >
      <p className="text-sm text-white truncate mb-1">{chat.title}</p>
      <p className="text-xs text-gray-500">
        {new Date(chat.timestamp).toLocaleDateString()}
      </p>
    </button>
  )
}

export default function Home() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [documents, setDocuments] = useState<RAGDocument[]>([])
  const [chatHistory, setChatHistory] = useState<ChatHistory[]>([])
  const [currentChatId, setCurrentChatId] = useState<string | null>(null)
  const [uploadQueue, setUploadQueue] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<string | null>(null)
  const [selectedCitation, setSelectedCitation] = useState<Source | null>(null)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Load documents on mount
  useEffect(() => {
    loadDocuments()
    loadChatHistory()
  }, [])

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]')
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight
      }
    }
  }, [messages])

  const loadDocuments = async () => {
    const result = await getDocuments(RAG_ID)
    if (result.success && result.documents) {
      setDocuments(result.documents)
    }
  }

  const loadChatHistory = () => {
    const stored = localStorage.getItem('chat_history')
    if (stored) {
      try {
        setChatHistory(JSON.parse(stored))
      } catch (e) {
        console.error('Failed to parse chat history', e)
      }
    }
  }

  const saveChatHistory = (history: ChatHistory[]) => {
    localStorage.setItem('chat_history', JSON.stringify(history))
    setChatHistory(history)
  }

  const handleSearch = async () => {
    if (!input.trim() || loading) return

    const userMessage: Message = {
      id: Date.now().toString(),
      type: 'user',
      content: input.trim(),
      timestamp: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setLoading(true)
    setError(null)

    try {
      const result = await callAIAgent(userMessage.content, KNOWLEDGE_SEARCH_AGENT_ID)

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: result.response.result?.answer || result.response.message || 'No response',
        timestamp: new Date().toISOString(),
        result: result.response.result as KnowledgeSearchResult,
        status: result.response.status,
      }

      const newMessages = [...messages, userMessage, assistantMessage]
      setMessages((prev) => [...prev, assistantMessage])

      // Save to chat history
      if (currentChatId) {
        const updatedHistory = chatHistory.map((chat) =>
          chat.id === currentChatId
            ? { ...chat, messages: newMessages, timestamp: new Date().toISOString() }
            : chat
        )
        saveChatHistory(updatedHistory)
      } else {
        const newChat: ChatHistory = {
          id: Date.now().toString(),
          title: userMessage.content.slice(0, 50) + (userMessage.content.length > 50 ? '...' : ''),
          timestamp: new Date().toISOString(),
          messages: newMessages,
        }
        setCurrentChatId(newChat.id)
        saveChatHistory([newChat, ...chatHistory])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed')
    } finally {
      setLoading(false)
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    const validFiles: File[] = []
    let errorMsg = ''

    files.forEach((file) => {
      const validation = validateFile(file)
      if (validation.valid) {
        validFiles.push(file)
      } else {
        errorMsg = validation.error || 'Invalid file'
      }
    })

    if (errorMsg) {
      setError(errorMsg)
    }

    if (validFiles.length > 0) {
      setUploadQueue((prev) => [...prev, ...validFiles])
    }

    if (e.target) {
      e.target.value = ''
    }
  }

  const handleUpload = async () => {
    if (uploadQueue.length === 0) return

    setUploading(true)
    setError(null)

    for (const file of uploadQueue) {
      setUploadProgress((prev) => ({ ...prev, [file.name]: true }))

      const result = await uploadAndTrainDocument(RAG_ID, file)

      if (!result.success) {
        setError(`Failed to upload ${file.name}: ${result.error}`)
      }

      setUploadProgress((prev) => {
        const updated = { ...prev }
        delete updated[file.name]
        return updated
      })
    }

    setUploading(false)
    setUploadQueue([])
    setUploadModalOpen(false)
    await loadDocuments()
  }

  const handleDeleteDocument = async (fileName: string) => {
    const result = await deleteDocuments(RAG_ID, [fileName])
    if (result.success) {
      setDocuments((prev) => prev.filter((doc) => doc.fileName !== fileName))
    } else {
      setError(`Failed to delete ${fileName}: ${result.error}`)
    }
  }

  const handleNewChat = () => {
    setMessages([])
    setCurrentChatId(null)
  }

  const handleLoadChat = (chat: ChatHistory) => {
    setMessages(chat.messages)
    setCurrentChatId(chat.id)
  }

  const removeFromQueue = (fileName: string) => {
    setUploadQueue((prev) => prev.filter((f) => f.name !== fileName))
  }

  return (
    <div className="h-screen bg-[#1a1a2e] flex overflow-hidden">
      {/* Left Sidebar */}
      <div
        className={cn(
          'border-r border-gray-800 bg-[#16161f] flex flex-col transition-all duration-300',
          sidebarOpen ? 'w-[280px]' : 'w-0'
        )}
      >
        {sidebarOpen && (
          <div className="flex flex-col h-full p-4">
            {/* Upload Documents Button */}
            <Button
              onClick={() => setUploadModalOpen(true)}
              className="w-full bg-purple-600 hover:bg-purple-700 text-white mb-4"
            >
              <Upload className="w-4 h-4 mr-2" />
              Upload Documents
            </Button>

            {/* Documents Section */}
            <div className="mb-6">
              <h3 className="text-sm font-semibold text-gray-400 mb-2 px-2">Documents</h3>
              <ScrollArea className="h-[200px]">
                <div className="space-y-2">
                  {documents.length === 0 ? (
                    <p className="text-xs text-gray-500 px-2">No documents uploaded</p>
                  ) : (
                    documents.map((doc, idx) => (
                      <DocumentItem key={idx} doc={doc} onDelete={handleDeleteDocument} />
                    ))
                  )}
                </div>
              </ScrollArea>
            </div>

            <Separator className="bg-gray-800 mb-4" />

            {/* Chat History Section */}
            <div className="flex-1 min-h-0">
              <h3 className="text-sm font-semibold text-gray-400 mb-2 px-2">Chat History</h3>
              <ScrollArea className="h-full">
                <div className="space-y-2">
                  {chatHistory.length === 0 ? (
                    <p className="text-xs text-gray-500 px-2">No chat history</p>
                  ) : (
                    chatHistory.map((chat) => (
                      <ChatHistoryItem
                        key={chat.id}
                        chat={chat}
                        isActive={chat.id === currentChatId}
                        onClick={() => handleLoadChat(chat)}
                      />
                    ))
                  )}
                </div>
              </ScrollArea>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="h-16 border-b border-gray-800 bg-[#16161f] flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-gray-400 hover:text-white"
            >
              {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </Button>
            <div className="flex items-center gap-2">
              <Brain className="w-6 h-6 text-purple-400" />
              <h1 className="text-xl font-bold text-white">Knowledge Search</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleNewChat}
              className="bg-purple-600/20 hover:bg-purple-600/30 text-purple-300"
            >
              <Plus className="w-4 h-4 mr-2" />
              New Chat
            </Button>
            <Button size="sm" variant="ghost" className="text-gray-400 hover:text-white">
              <Settings className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Chat Display Area */}
        <div className="flex-1 overflow-hidden flex flex-col items-center">
          <div className="w-full max-w-[800px] flex-1 flex flex-col">
            {messages.length === 0 ? (
              <EmptyState />
            ) : (
              <ScrollArea className="flex-1 px-6 py-4" ref={scrollAreaRef}>
                {messages.map((msg) =>
                  msg.type === 'user' ? (
                    <UserMessage key={msg.id} content={msg.content} />
                  ) : (
                    <AssistantMessage
                      key={msg.id}
                      message={msg}
                      onCitationClick={setSelectedCitation}
                    />
                  )
                )}
                {loading && (
                  <div className="flex justify-start mb-4">
                    <div className="bg-gray-800/50 border border-gray-700 rounded-2xl px-4 py-3">
                      <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
                    </div>
                  </div>
                )}
              </ScrollArea>
            )}

            {/* Error Display */}
            {error && (
              <div className="px-6 py-2">
                <div className="bg-red-900/20 border border-red-500/30 rounded-lg px-4 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-400" />
                    <p className="text-sm text-red-200">{error}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setError(null)}
                    className="text-red-400 hover:text-red-300"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* Search Input Bar */}
            <div className="p-6">
              <div className="relative">
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      handleSearch()
                    }
                  }}
                  placeholder="Ask anything about your documents..."
                  className="h-12 pr-12 bg-gray-800/50 border-gray-700 text-white placeholder:text-gray-500 focus:border-purple-500 focus:ring-purple-500/20"
                  disabled={loading}
                />
                <Button
                  size="sm"
                  onClick={handleSearch}
                  disabled={loading || !input.trim()}
                  className="absolute right-2 top-2 bg-purple-600 hover:bg-purple-700 text-white"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Upload Modal */}
      <Dialog open={uploadModalOpen} onOpenChange={setUploadModalOpen}>
        <DialogContent className="bg-[#16161f] border-gray-800 text-white max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="text-white">Upload Documents</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Dropzone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-700 rounded-lg p-8 text-center cursor-pointer hover:border-purple-500 hover:bg-purple-900/10 transition-colors"
            >
              <Upload className="w-12 h-12 text-gray-500 mx-auto mb-3" />
              <p className="text-sm text-gray-300 mb-1">
                Drag and drop files here or{' '}
                <span className="text-purple-400 underline">browse files</span>
              </p>
              <p className="text-xs text-gray-500">PDF, DOCX, TXT files supported (max 50MB)</p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt"
              onChange={handleFileSelect}
              className="hidden"
            />

            {/* Upload Queue */}
            {uploadQueue.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-gray-300">Files to upload:</h4>
                {uploadQueue.map((file) => (
                  <div
                    key={file.name}
                    className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <FileText className="w-4 h-4 text-purple-400 flex-shrink-0" />
                      <span className="text-sm text-white truncate">{file.name}</span>
                      {uploadProgress[file.name] && (
                        <Loader2 className="w-4 h-4 text-purple-400 animate-spin" />
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeFromQueue(file.name)}
                      disabled={uploading}
                      className="text-gray-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setUploadModalOpen(false)
                  setUploadQueue([])
                }}
                disabled={uploading}
                className="border-gray-700 text-gray-300 hover:bg-gray-800"
              >
                Cancel
              </Button>
              <Button
                onClick={handleUpload}
                disabled={uploadQueue.length === 0 || uploading}
                className="bg-purple-600 hover:bg-purple-700 text-white"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  'Done'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Citation Dialog */}
      <Dialog open={!!selectedCitation} onOpenChange={() => setSelectedCitation(null)}>
        <DialogContent className="bg-[#16161f] border-gray-800 text-white">
          <DialogHeader>
            <DialogTitle className="text-white">Source Citation</DialogTitle>
          </DialogHeader>
          {selectedCitation && (
            <div className="space-y-3">
              <div>
                <p className="text-xs text-gray-400 mb-1">Document:</p>
                <p className="text-sm text-white">{selectedCitation.document_name || 'Unknown'}</p>
              </div>
              {selectedCitation.page && (
                <div>
                  <p className="text-xs text-gray-400 mb-1">Page:</p>
                  <p className="text-sm text-white">{selectedCitation.page}</p>
                </div>
              )}
              {selectedCitation.chunk_id && (
                <div>
                  <p className="text-xs text-gray-400 mb-1">Chunk ID:</p>
                  <p className="text-sm text-white font-mono text-xs">{selectedCitation.chunk_id}</p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
