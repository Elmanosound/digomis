import { useState, useEffect, useRef, useCallback } from 'react';
import { Send, MessageCircle } from 'lucide-react';
import { useFamilyStore } from '../stores/familyStore';
import { useAuthStore } from '../stores/authStore';
import { useNotificationStore } from '../stores/notificationStore';
import { Avatar } from '../components/ui/Avatar';
import { EmptyState } from '../components/ui/EmptyState';
import { getSocket } from '../config/socket';
import api from '../config/api';
import type { Message } from '@digomis-family/shared';
import { format } from 'date-fns';
import { clsx } from 'clsx';

export function ChatPage() {
  const { activeFamily } = useFamilyStore();
  const { user } = useAuthStore();
  const { reset } = useNotificationStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Clear the unread badge as soon as the user opens the chat
  useEffect(() => { reset(); }, [reset]);

  const fetchMessages = useCallback(async () => {
    if (!activeFamily) return;
    const { data } = await api.get(`/families/${activeFamily._id}/messages`);
    setMessages(data.messages);
  }, [activeFamily]);

  useEffect(() => { fetchMessages(); }, [fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleMessage = (data: { message: Message }) => {
      setMessages((prev) => [...prev, data.message]);
    };

    const handleTyping = (data: { firstName: string; userId: string }) => {
      if (data.userId !== user?._id) {
        setTypingUser(data.firstName);
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => setTypingUser(null), 2000);
      }
    };

    socket.on('chat:message', handleMessage);
    socket.on('chat:typing', handleTyping);

    return () => {
      socket.off('chat:message', handleMessage);
      socket.off('chat:typing', handleTyping);
    };
  }, [user]);

  // Discussion à l'écran : le serveur ne m'envoie pas de notification pour ses messages.
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !activeFamily) return;
    const familyId = activeFamily._id;
    const report = () => socket.emit('chat:viewing', { familyId, viewing: document.visibilityState === 'visible' });
    report();
    socket.on('connect', report);
    document.addEventListener('visibilitychange', report);
    return () => {
      socket.off('connect', report);
      document.removeEventListener('visibilitychange', report);
      socket.emit('chat:viewing', { familyId, viewing: false });
    };
  }, [activeFamily]);

  const sendMessage = () => {
    if (!text.trim() || !activeFamily) return;
    const socket = getSocket();
    if (socket) {
      socket.emit('chat:send', { familyId: activeFamily._id, content: text, type: 'text' });
    }
    setText('');
  };

  const handleTyping = () => {
    const socket = getSocket();
    if (socket && activeFamily) {
      socket.emit('chat:typing', { familyId: activeFamily._id });
    }
  };

  if (!activeFamily) {
    return <EmptyState icon={<MessageCircle className="w-12 h-12" />} title="Pas de groupe" description="Rejoignez un groupe pour commencer a discuter" />;
  }

  return (
    <div className="-m-4 -mb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:m-0 flex flex-col h-[calc(100dvh-7.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1px)] lg:h-[calc(100dvh-7rem)]">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3">
        {messages.length === 0 ? (
          <EmptyState icon={<MessageCircle className="w-12 h-12" />} title="Aucun message" description="Envoyez le premier message !" />
        ) : (
          messages.map((msg) => {
            const sender = msg.sender as unknown as { _id?: string; id?: string; firstName: string; lastName: string; avatarUrl?: string };
            // Les messages reçus en direct (socket) n'ont que `id`, ceux de l'API ont aussi `_id`.
            const isOwn = (sender?._id ?? sender?.id ?? msg.sender) === user?._id;
            return (
              <div key={msg._id ?? (msg as unknown as { id: string }).id} className={clsx('flex gap-2', isOwn && 'flex-row-reverse')}>
                {!isOwn && <Avatar name={`${sender.firstName || ''} ${sender.lastName || ''}`} src={sender.avatarUrl} size="sm" />}
                <div className={clsx('max-w-[80%] sm:max-w-[70%]', isOwn ? 'items-end' : 'items-start')}>
                  {!isOwn && <p className="text-xs text-gray-500 mb-0.5">{sender.firstName}</p>}
                  <div className={clsx(
                    'px-3 py-2 rounded-2xl text-[15px] sm:text-sm break-words',
                    isOwn ? 'bg-primary-600 text-white rounded-br-md' : 'bg-gray-200 dark:bg-gray-700 rounded-bl-md'
                  )}>
                    {msg.content}
                  </div>
                  <p className="text-[10px] text-gray-400 mt-0.5">{format(new Date(msg.createdAt), 'HH:mm')}</p>
                </div>
              </div>
            );
          })
        )}
        {typingUser && (
          <div className="text-xs text-gray-500 italic">{typingUser} est en train d'ecrire...</div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-gray-200 dark:border-gray-700 p-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => { setText(e.target.value); handleTyping(); }}
            onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
            placeholder="Ecrire un message..."
            enterKeyHint="send"
            className="input-field min-w-0 flex-1"
          />
          <button
            onClick={sendMessage}
            disabled={!text.trim()}
            aria-label="Envoyer"
            className="shrink-0 p-2.5 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
