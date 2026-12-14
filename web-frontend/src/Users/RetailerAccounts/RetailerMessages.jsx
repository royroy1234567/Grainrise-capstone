import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCheck, Loader2, MessageCircle, Search, Send, ShieldCheck } from "lucide-react";
import { useLocation } from "react-router-dom";
import Breadcrumbs from "../../Components/Minor-Components/Breadcrumbs";
import { ArticleMessageContent } from "../../Components/Minor-Components/ArticleAttachmentCard";
import {
  ConversationSearchBar,
  ConversationSearchEmptyState,
} from "../../Components/Minor-Components/ConversationSearchBar";
import ConversationSettingsMenu, {
  BlockedConversationBanner,
  ConversationMutedBadge,
  ThreadUnreadIndicator,
} from "../../Components/Minor-Components/ConversationSettingsMenu";
import useConversationStatus from "../../Components/hooks/useConversationStatus";
import ProfanityWarningModal from "../../Components/Modals/ProfanityWarningModal";
import useRetailerMessages from "../../Components/hooks/Retailer/useRetailerMessages";
import { filterConversationMessages } from "../../utils/chatMessageSearch";

const getInitials = (name) =>
  String(name || "User")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "U";

const formatTimestamp = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit" }).format(date);
  }
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(date);
};

export default function RetailerMessages() {
  const {
    threads,
    activeThread,
    messages,
    isThreadsLoading,
    isMessagesLoading,
    isSending,
    threadsError,
    messagesError,
    sendError,
    loadThreads,
    selectThread,
    sendMessage,
    clearSendError,
    isPartnerTyping,
    emitTyping,
    stopTyping,
  } = useRetailerMessages();
  const location = useLocation();
  const [search, setSearch] = useState("");
  const [inputText, setInputText] = useState("");
  const [draftsByThread, setDraftsByThread] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [mobileView, setMobileView] = useState("list");
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState("");
  const [profanity, setProfanity] = useState({ isOpen: false, message: "", detectedWords: [] });

  const {
    status: convStatus,
    actionLoading: convStatusLoading,
    error: convStatusError,
    mute: muteConversation,
    unmute: unmuteConversation,
    block: blockConversation,
    unblock: unblockConversation,
    refresh: refreshConversationStatus,
  } = useConversationStatus({
    threadId: activeThread?.thread_id,
    participantType: activeThread?.participant_type,
    participantId: activeThread?.participant_id,
    enabled: Boolean(activeThread),
    onStatusChange: () => {
      loadThreads(search).catch(() => {});
    },
  });
  const endRef = useRef(null);
  const openedTargetRef = useRef("");

  useEffect(() => {
    const timer = window.setTimeout(() => loadThreads(search).catch(() => {}), search ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [loadThreads, search]);

  useEffect(() => {
    if (!activeThread && threads[0] && !location.state) {
      selectThread(threads[0], true).catch(() => {});
    }
  }, [activeThread, location.state, selectThread, threads]);

  useEffect(() => {
    const target = location.state;
    if (!target) return;
    const participantType = target.participant_type || target.participantType;
    const participantId = target.participant_id || target.recipientId;
    if (!participantType || !participantId) return;
    const targetKey = target.thread_id || `${participantType}_${participantId}`;
    if (openedTargetRef.current === targetKey) return;
    openedTargetRef.current = targetKey;
    setMobileView("chat");
    setShowMessageSearch(false);
    setMessageSearchQuery("");
    selectThread({
      thread_id: targetKey,
      participant_type: participantType,
      participant_id: participantId,
      name: target.name || target.recipientName || "Contact",
      role: target.role || "Contact",
      subtitle: target.subtitle || target.role || "Contact",
    }).catch(() => {});
  }, [location.state, selectThread]);

  useEffect(() => {
    if (!activeThread || isMessagesLoading || messageSearchQuery.trim()) return;
    const timer = window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    return () => window.clearTimeout(timer);
  }, [activeThread, isMessagesLoading, messages, messageSearchQuery]);

  const handleSelect = (thread) => {
    const prevKey = activeThread?.thread_id || "";
    const nextKey = thread?.thread_id || "";
    setMobileView("chat");
    if (prevKey && prevKey === nextKey) return;

    if (prevKey) {
      setDraftsByThread((prev) => ({ ...prev, [prevKey]: inputText }));
    }
    stopTyping();
    clearSendError();
    setInputText(draftsByThread[nextKey] || "");
    setReplyingTo(null);
    setShowMessageSearch(false);
    setMessageSearchQuery("");
    selectThread(thread).catch(() => {});
  };

  const displayedMessages = useMemo(
    () =>
      filterConversationMessages(
        messages,
        messageSearchQuery,
        (m) => m.message_content || m.message_text || ""
      ),
    [messages, messageSearchQuery]
  );

  const handleSend = async (event) => {
    event.preventDefault();
    if (convStatus.is_blocked) return;
    const text = inputText.trim();
    if (!text || isSending) return;
    const reply = replyingTo;
    setInputText("");
    setReplyingTo(null);
    try {
      await sendMessage(text, reply);
    } catch (error) {
      const data = error?.data || {};
      if (data.code === "CONVERSATION_BLOCKED" || error?.code === "CONVERSATION_BLOCKED") {
        refreshConversationStatus();
        return;
      }
      if (data.code === "PROFANITY_DETECTED" || data.blocked || error?.code === "PROFANITY_DETECTED") {
        setInputText(text);
        setReplyingTo(reply);
        setProfanity({
          isOpen: true,
          message: data.message || error.message,
          detectedWords: data.detected_words || data.matches || [],
        });
      }
    }
  };

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Support" }, { label: "Messages" }]} />
      <div>
        <h2 className="text-[clamp(2rem,3vw,2.5rem)] font-extrabold tracking-[-0.03em] text-slate-900">
          Messages &amp; Inquiries
        </h2>
        <p className="text-sm text-slate-500">Communicate directly with registered GrainRise partners.</p>
      </div>

      <div className="dark-readable-messages grid min-h-[680px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:h-[680px] lg:grid-cols-[360px_1fr]">
        <aside className={`${mobileView === "chat" ? "hidden lg:flex" : "flex"} h-[680px] flex-col border-b border-slate-200 lg:h-auto lg:border-b-0 lg:border-r`}>
          <div className="border-b border-slate-200 p-4">
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search conversations..." className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E]" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {isThreadsLoading && !threads.length ? (
              <div className="flex min-h-52 items-center justify-center"><Loader2 className="animate-spin text-[#0B5D1E]" size={22} /></div>
            ) : threadsError ? (
              <p className="p-5 text-center text-xs text-red-600">{threadsError}</p>
            ) : !threads.length ? (
              <div className="flex min-h-52 flex-col items-center justify-center p-6 text-center text-slate-400"><MessageCircle size={28} /><p className="mt-2 text-xs">No conversations yet.</p></div>
            ) : threads.map((thread) => {
              const selected = activeThread?.thread_id === thread.thread_id;
              return (
                <button key={thread.thread_id} type="button" onClick={() => handleSelect(thread)} className={`flex w-full items-start gap-3 border-b border-slate-100 p-4 text-left ${selected ? "bg-emerald-50/70" : "hover:bg-slate-50"}`}>
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${selected ? "bg-[#0B5D1E] text-white" : "bg-slate-100 text-slate-600"}`}>{getInitials(thread.name)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2"><p className="truncate text-sm font-semibold text-slate-900">{thread.name}</p><span className="shrink-0 text-[10px] text-slate-400">{formatTimestamp(thread.latest_message_at)}</span></div>
                    <p className="truncate text-xs text-slate-500">{thread.subtitle || thread.role}</p>
                    <p className={`mt-2 truncate text-xs ${thread.unread_count && !thread.is_muted ? "font-semibold text-slate-800" : "text-slate-500"}`}>{thread.is_sender_me ? "You: " : ""}{thread.latest_message}</p>
                  </div>
                  <ThreadUnreadIndicator unread={thread.unread_count} isMuted={Boolean(thread.is_muted)} selected={selected} />
                </button>
              );
            })}
          </div>
        </aside>

        <section className={`${mobileView === "chat" ? "flex" : "hidden lg:flex"} h-[680px] min-h-[500px] flex-col bg-slate-50/50 lg:h-auto`}>
          {activeThread ? (
            <>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white p-4">
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileView("list")}
                    aria-label="Back to conversations"
                    className="inline-flex lg:hidden items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <ArrowLeft size={15} />
                    <span>Back</span>
                  </button>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white">{getInitials(activeThread.name)}</div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-gray-900">{activeThread.name}</h3>
                      <ConversationMutedBadge status={convStatus} />
                    </div>
                    <p className="flex items-center gap-1 text-xs font-medium text-emerald-700"><ShieldCheck size={13} />{activeThread.role || "Contact"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMessageSearch((prev) => {
                        if (prev) setMessageSearchQuery("");
                        return !prev;
                      });
                    }}
                    title="Search in conversation"
                    aria-label="Search in conversation"
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                      showMessageSearch
                        ? "border-[#0B5D1E] bg-emerald-50 text-[#0B5D1E]"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Search size={13} />
                    <span className="hidden sm:inline">Search</span>
                  </button>
                  <ConversationSettingsMenu
                    status={convStatus}
                    actionLoading={convStatusLoading}
                    error={convStatusError}
                    onMute={muteConversation}
                    onUnmute={unmuteConversation}
                    onBlock={blockConversation}
                    onUnblock={unblockConversation}
                    participantName={activeThread.name || "this contact"}
                    buttonClassName="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 cursor-pointer"
                  />
                </div>
              </header>
              {showMessageSearch && (
                <ConversationSearchBar
                  query={messageSearchQuery}
                  onChange={setMessageSearchQuery}
                  onClear={() => {
                    setMessageSearchQuery("");
                    setShowMessageSearch(false);
                  }}
                  matchCount={displayedMessages.length}
                  totalCount={messages.length}
                />
              )}
              <div className="flex-1 overflow-y-auto p-5">
                {isMessagesLoading ? <div className="flex h-full items-center justify-center"><Loader2 className="animate-spin text-[#0B5D1E]" size={22} /></div> : messagesError ? <p className="text-center text-xs text-red-600">{messagesError}</p> : displayedMessages.length === 0 && messageSearchQuery.trim() ? (
                  <ConversationSearchEmptyState
                    query={messageSearchQuery}
                    onClear={() => setMessageSearchQuery("")}
                  />
                ) : displayedMessages.map((message) => (
                  <div key={message.message_id} className={`mb-3 flex flex-col ${message.is_mine ? "items-end" : "items-start"}`}>
                    {message.replied_message && (
                      <button
                        type="button"
                        disabled={convStatus.is_blocked}
                        onClick={() => { if (!convStatus.is_blocked) setReplyingTo(message.replied_message); }}
                        className="mb-1 max-w-[80%] truncate rounded-lg bg-slate-100 px-3 py-1 text-left text-[10px] text-slate-500 disabled:cursor-default"
                      >
                        Replying to: {message.replied_message.message_content}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={convStatus.is_blocked}
                      onClick={() => { if (!convStatus.is_blocked) setReplyingTo(message); }}
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-left text-sm disabled:cursor-default ${message.is_mine ? "rounded-br-none bg-emerald-700 text-white" : "rounded-bl-none border border-slate-200 bg-white text-gray-800 shadow-xs"}`}
                    >
                      <ArticleMessageContent content={message.message_content || message.message_text} isMine={message.is_mine} highlightQuery={messageSearchQuery} className="leading-relaxed" />
                    </button>
                    <span className="mt-1 flex items-center gap-1 px-1 text-[10px] text-gray-400">{formatTimestamp(message.created_at)} {message.is_mine && <CheckCheck size={12} />}</span>
                  </div>
                ))}
                {!convStatus.is_blocked && isPartnerTyping && <p className="text-xs italic text-slate-400">Typing...</p>}
                <div ref={endRef} />
              </div>
              {convStatus.is_blocked ? (
                <div className="border-t border-slate-200 bg-white p-4">
                  <BlockedConversationBanner
                    status={convStatus}
                    onUnblock={unblockConversation}
                    loading={convStatusLoading}
                    participantName={activeThread.name || "this contact"}
                  />
                </div>
              ) : (
              <form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-4">
                {replyingTo && <div className="mb-2 flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800"><span className="truncate">Replying to: {replyingTo.message_content}</span><button type="button" onClick={() => setReplyingTo(null)}>Cancel</button></div>}
                {sendError && <p className="mb-2 text-xs text-red-600">{sendError}</p>}
                <div className="flex gap-2">
                  <input value={inputText} onChange={(e) => { setInputText(e.target.value); emitTyping(e.target.value); }} onBlur={stopTyping} placeholder={`Message ${activeThread.name}...`} className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:ring-1 focus:ring-emerald-600" />
                  <button disabled={isSending || !inputText.trim()} className="rounded-xl bg-emerald-700 px-4 text-white disabled:opacity-50"><Send size={16} /></button>
                </div>
              </form>
              )}
            </>
          ) : <div className="flex flex-1 flex-col items-center justify-center text-slate-400"><MessageCircle size={34} /><p className="mt-2 text-sm">Select a conversation to start messaging.</p></div>}
        </section>
      </div>
      <ProfanityWarningModal isOpen={profanity.isOpen} onClose={() => setProfanity((prev) => ({ ...prev, isOpen: false }))} message={profanity.message} detectedWords={profanity.detectedWords} />
    </div>
  );
}
