import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  UserRound,
  CornerUpLeft,
  X,
  Building2,
} from "lucide-react";
import useWarehouseMessages from "../../../Components/hooks/Warehouse/useWarehouseMessages";
import { ArticleMessageContent } from "../../../Components/Minor-Components/ArticleAttachmentCard";
import {
  ConversationSearchBar,
  ConversationSearchEmptyState,
} from "../../../Components/Minor-Components/ConversationSearchBar";
import ConversationSettingsMenu, {
  BlockedConversationBanner,
  ConversationMutedBadge,
  ThreadUnreadIndicator,
} from "../../../Components/Minor-Components/ConversationSettingsMenu";
import useConversationStatus from "../../../Components/hooks/useConversationStatus";
import ProfanityWarningModal from "../../../Components/Modals/ProfanityWarningModal";
import { filterConversationMessages } from "../../../utils/chatMessageSearch";

// ============================================================
// HELPERS
// ============================================================

function getInitials(name) {
  const words = String(name || "User")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) {
    return "U";
  }

  if (words.length === 1) {
    return words[0].slice(0, 1).toUpperCase();
  }

  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function formatTimestamp(value) {
  if (!value) return "";

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  const today = new Date();
  const sameDay =
    parsed.getFullYear() === today.getFullYear() &&
    parsed.getMonth() === today.getMonth() &&
    parsed.getDate() === today.getDate();

  if (sameDay) {
    return new Intl.DateTimeFormat("en-PH", {
      hour: "numeric",
      minute: "2-digit",
    }).format(parsed);
  }

  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
  }).format(parsed);
}

function formatFullTimestamp(value) {
  if (!value) return "";

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

// ============================================================
// THREAD ITEM COMPONENT
// ============================================================

function ThreadItem({ thread, selected, onSelect }) {
  const unread = Number(thread.unread_count || 0);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-start gap-3 border-b border-slate-100 p-4 text-left transition cursor-pointer ${
        selected ? "bg-emerald-50/70" : "bg-white hover:bg-slate-50"
      }`}
    >
      {/* Avatar */}
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          selected ? "bg-[#0B5D1E] text-white" : "bg-slate-100 text-slate-600"
        }`}
      >
        {getInitials(thread.name)}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h4 className="truncate text-sm font-semibold text-slate-900">
            {thread.name || "Contact"}
          </h4>

          {thread.latest_message_at && (
            <span className="shrink-0 text-[10px] text-slate-400">
              {formatTimestamp(thread.latest_message_at)}
            </span>
          )}
        </div>

        <p className="mt-0.5 truncate text-xs text-slate-500">
          {thread.subtitle || thread.role || "Conversation"}
        </p>

        <div className="mt-2 flex items-center justify-between gap-2">
          <p
            className={`min-w-0 flex-1 truncate text-xs ${
              unread > 0 && !thread.is_muted ? "font-semibold text-slate-800" : "font-normal text-slate-500"
            }`}
          >
            {thread.is_sender_me ? "You: " : ""}
            {thread.latest_message || "No messages yet. Click to chat."}
          </p>

          <ThreadUnreadIndicator
            unread={unread}
            isMuted={Boolean(thread.is_muted)}
            selected={selected}
          />
        </div>
      </div>
    </button>
  );
}

// ============================================================
// MAIN WAREHOUSE MESSAGES TAB COMPONENT
// ============================================================

export default function WarehouseManagerMessagesTab({ initialConversation = null }) {
  const location = useLocation();

  const {
    threads,
    branches,
    activeBranchId,
    setActiveBranchId,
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
    refreshActiveThread,
    clearSendError,
    isPartnerTyping,
    emitTyping,
    stopTyping,
  } = useWarehouseMessages();

  const [search, setSearch] = useState("");
  const [inputMessage, setInputMessage] = useState("");
  const [draftsByThread, setDraftsByThread] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [mobileView, setMobileView] = useState("list");
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState("");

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
    branchId: activeBranchId,
    enabled: Boolean(activeThread),
    onStatusChange: () => {
      loadThreads(search).catch(() => {});
    },
  });
  const [profanityModal, setProfanityModal] = useState({
    isOpen: false,
    message: "",
    detectedWords: [],
  });

  const threadEndRef = useRef(null);
  const textareaRef = useRef(null);
  const openedTargetRef = useRef("");

  // ── Load Threads ──────────────────────────────────────────
  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadThreads(search).catch(() => {});
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [search, loadThreads]);

  // ── Handle Initial Conversation or Supplier Management "Message Them" ─────
  useEffect(() => {
    const targetState = initialConversation || location.state;
    if (!targetState) return;

    const pType =
      targetState.participant_type ||
      targetState.participantType ||
      (targetState.recipientId ? "supplier" : "");
    const pId = targetState.participant_id || targetState.recipientId;
    const pName = targetState.name || targetState.recipientName || "Contact";
    const pRole = targetState.role || (pType === "supplier" ? "Supplier" : "Contact");

    if (!pType || !pId) return;

    const targetKey = `${pType}_${pId}`;
    if (openedTargetRef.current === targetKey) return;

    openedTargetRef.current = targetKey;
    clearSendError();
    setInputMessage(draftsByThread[targetKey] || "");
    setReplyingTo(null);
    setShowMessageSearch(false);
    setMessageSearchQuery("");
    setMobileView("chat");

    selectThread({
      thread_id: targetKey,
      participant_type: pType,
      participant_id: pId,
      name: pName,
      role: pRole,
      subtitle: targetState.subtitle || (pType === "supplier" ? "Miller / Supplier" : pRole),
    }).catch(() => {});
  }, [initialConversation, location.state, selectThread, clearSendError]);

  // ── Auto Scroll to Latest Message ─────────────────────────
  useEffect(() => {
    if (!activeThread || isMessagesLoading || messageSearchQuery.trim()) {
      return;
    }

    const timer = window.setTimeout(() => {
      threadEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }, 50);

    return () => window.clearTimeout(timer);
  }, [activeThread, messages, isMessagesLoading, messageSearchQuery]);

  // ── Select Thread ─────────────────────────────────────────
  const handleSelectThread = async (thread) => {
    const prevKey = activeThread?.thread_id || "";
    const nextKey = thread?.thread_id || "";
    setMobileView("chat");
    if (prevKey && prevKey === nextKey) return;

    if (prevKey) {
      setDraftsByThread((prev) => ({ ...prev, [prevKey]: inputMessage }));
    }
    stopTyping();
    clearSendError();
    setInputMessage(draftsByThread[nextKey] || "");
    setReplyingTo(null);
    setShowMessageSearch(false);
    setMessageSearchQuery("");

    try {
      await selectThread(thread);
    } catch {
      // Error handled by hook
    }
  };

  // ── Send Message ──────────────────────────────────────────
  const handleSend = async (e) => {
    if (e) e.preventDefault();
    if (convStatus.is_blocked) return;

    const trimmed = inputMessage.trim();
    if (!trimmed || isSending) return;

    try {
      await sendMessage(trimmed, replyingTo?.message_id || null);
      setInputMessage("");
      setReplyingTo(null);
      textareaRef.current?.focus();
    } catch (err) {
      const errData = err?.data || {};
      if (
        errData.code === "CONVERSATION_BLOCKED" ||
        err?.code === "CONVERSATION_BLOCKED"
      ) {
        refreshConversationStatus();
        return;
      }
      if (
        errData.code === "PROFANITY_DETECTED" ||
        errData.blocked ||
        err?.code === "PROFANITY_DETECTED" ||
        err?.blocked
      ) {
        setProfanityModal({
          isOpen: true,
          message:
            errData.message ||
            err.message ||
            "Your message contains a prohibited word. Please remove it before submitting.",
          detectedWords:
            errData.detected_words ||
            err.detected_words ||
            errData.matches ||
            err.matches ||
            [],
        });
        return;
      }
      // Error handled by hook
    }
  };

  const handleMessageKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend(e);
    }
  };

  const activeKey = activeThread?.thread_id || "";
  const displayedMessages = useMemo(
    () =>
      filterConversationMessages(
        messages,
        messageSearchQuery,
        (m) => m.message_content || m.message_text || ""
      ),
    [messages, messageSearchQuery]
  );

  return (
    <div className="dark-readable-messages overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex min-h-[680px] flex-col lg:h-[680px] lg:flex-row">
        {/* ==================================================
            LEFT - CONVERSATION LIST
        ================================================== */}
        <aside
          className={`${
            mobileView === "chat" ? "hidden lg:flex" : "flex"
          } h-[680px] w-full flex-col border-b border-slate-200 bg-white lg:h-auto lg:w-[360px] lg:shrink-0 lg:border-b-0 lg:border-r`}
        >
          {/* SEARCH & REFRESH */}
          <div className="border-b border-slate-100 p-4 space-y-3">
            {/* Multi-Branch Selector if Manager owns multiple branches */}
            {branches.length > 1 && (
              <div className="flex items-center gap-2">
                <Building2 size={15} className="text-slate-400 shrink-0" />
                <select
                  value={activeBranchId || ""}
                  onChange={(e) => setActiveBranchId(Number(e.target.value))}
                  className="w-full text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E] transition cursor-pointer"
                >
                  {branches.map((b) => (
                    <option key={b.warehouse_profile_id} value={b.warehouse_profile_id}>
                      {b.business_name} ({b.municipality || ""})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search conversations..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-xs font-normal text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E]"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => loadThreads(search).catch(() => {})}
                disabled={isThreadsLoading}
                title="Refresh conversations"
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-[#0B5D1E] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  size={15}
                  className={isThreadsLoading ? "animate-spin" : ""}
                />
              </button>
            </div>
          </div>

          {/* THREAD LIST */}
          <div className="flex-1 overflow-y-auto">
            {isThreadsLoading && threads.length === 0 ? (
              <div className="flex h-full min-h-48 items-center justify-center">
                <div className="text-center">
                  <Loader2 size={23} className="mx-auto animate-spin text-[#0B5D1E]" />
                  <p className="mt-2 text-xs text-slate-500">Loading conversations...</p>
                </div>
              </div>
            ) : threadsError ? (
              <div className="p-4">
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-xs leading-5 text-red-700">
                  {threadsError}
                </div>
              </div>
            ) : threads.length === 0 ? (
              <div className="flex min-h-52 flex-col items-center justify-center px-6 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <MessageCircle size={20} />
                </div>

                <p className="mt-3 text-sm font-semibold text-slate-600">
                  No conversations found
                </p>

                <p className="mt-1 text-xs leading-5 text-slate-400">
                  Your conversations with millers, retailers, and other contacts will appear here.
                </p>
              </div>
            ) : (
              threads.map((thread) => (
                <ThreadItem
                  key={thread.thread_id}
                  thread={thread}
                  selected={thread.thread_id === activeKey}
                  onSelect={() => handleSelectThread(thread)}
                />
              ))
            )}
          </div>
        </aside>

        {/* ==================================================
            RIGHT - CHAT
        ================================================== */}
        <main
          className={`${
            mobileView === "chat" ? "flex" : "hidden lg:flex"
          } h-[680px] min-h-[500px] min-w-0 flex-1 flex-col bg-slate-50/50 lg:h-auto`}
        >
          {!activeThread ? (
            /* EMPTY STATE */
            <div className="flex flex-1 items-center justify-center p-8">
              <div className="max-w-md text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-[#0B5D1E]">
                  <MessageCircle size={25} />
                </div>

                <h3 className="mt-4 text-base font-bold text-slate-800">
                  Select a conversation
                </h3>

                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Choose a contact from the left to view messages and continue your discussion.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* HEADER */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-5 py-4">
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
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B5D1E] text-xs font-bold text-white">
                    {getInitials(activeThread.name)}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-slate-900">
                        {activeThread.name || "Contact"}
                      </h3>
                      {activeThread.role && (
                        <span className="inline-block rounded-md border border-emerald-100 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          {activeThread.role}
                        </span>
                      )}
                      <ConversationMutedBadge status={convStatus} />
                    </div>

                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {activeThread.subtitle || "Direct Message"}
                    </p>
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
                  <button
                    type="button"
                    onClick={() => refreshActiveThread().catch(() => {})}
                    disabled={isMessagesLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-normal text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      size={13}
                      className={isMessagesLoading ? "animate-spin" : ""}
                    />
                    <span className="hidden sm:inline">Refresh</span>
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
              </div>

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

              {/* CHAT MESSAGES */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                {isMessagesLoading ? (
                  <div className="flex h-full min-h-64 items-center justify-center">
                    <div className="text-center">
                      <Loader2 size={25} className="mx-auto animate-spin text-[#0B5D1E]" />
                      <p className="mt-3 text-xs text-slate-500">Loading conversation...</p>
                    </div>
                  </div>
                ) : messagesError ? (
                  <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-700">
                    {messagesError}
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex h-full min-h-64 items-center justify-center">
                    <div className="max-w-sm text-center">
                      <UserRound size={29} className="mx-auto text-slate-300" />
                      <p className="mt-3 text-sm font-semibold text-slate-600">
                        Start the conversation
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-400">
                        Send a message to start chatting with {activeThread.name}.
                      </p>
                    </div>
                  </div>
                ) : displayedMessages.length === 0 && messageSearchQuery.trim() ? (
                  <ConversationSearchEmptyState
                    query={messageSearchQuery}
                    onClear={() => setMessageSearchQuery("")}
                  />
                ) : (
                  <div className="space-y-3">
                    {displayedMessages.map((message) => {
                      const mine =
                        message.sender_type === "warehouse" ||
                        message.is_mine === true ||
                        message.sender_type === "me";

                      return (
                        <div
                          key={message.message_id}
                          className={`group flex w-full ${mine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`flex max-w-[86%] items-end gap-2 sm:max-w-[72%] ${
                              mine ? "flex-row-reverse" : "flex-row"
                            }`}
                          >
                            {!mine && (
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[9px] font-bold text-slate-600">
                                {getInitials(activeThread.name)}
                              </div>
                            )}

                            <div className="relative">
                              <div
                                className={`rounded-2xl px-4 py-3 text-sm leading-6 ${
                                  mine
                                    ? "rounded-br-md bg-[#0B5D1E] text-white"
                                    : "rounded-bl-md border border-slate-200 bg-white text-slate-700 shadow-2xs"
                                }`}
                              >
                                {/* Quoted Replied Message */}
                                {message.replied_message && (
                                  <div
                                    className={`mb-2 rounded-lg px-2.5 py-1.5 text-xs border-l-2 ${
                                      mine
                                        ? "bg-emerald-800/40 border-white/70 text-white/90"
                                        : "bg-slate-50 border-emerald-600 text-slate-600"
                                    }`}
                                  >
                                    <p className="font-semibold text-[10px]">
                                      {message.replied_message.sender_name || "Reply"}
                                    </p>
                                    <p className="truncate text-[11px] italic">
                                      {message.replied_message.message_content}
                                    </p>
                                  </div>
                                )}

                                <ArticleMessageContent
                                  content={message.message_content || message.message_text}
                                  attachment={message.message_attachment}
                                  isMine={mine}
                                  highlightQuery={messageSearchQuery}
                                />
                              </div>

                              <div
                                className={`mt-1 flex items-center gap-2 text-[10px] text-slate-400 ${
                                  mine ? "justify-end text-right" : "justify-start text-left"
                                }`}
                              >
                                <span title={formatFullTimestamp(message.created_at)}>
                                  {formatFullTimestamp(message.created_at)}
                                </span>

                                {/* Quick Reply Button */}
                                {!convStatus.is_blocked && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo(message);
                                      textareaRef.current?.focus();
                                    }}
                                    className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
                                    title="Reply to this message"
                                  >
                                    <CornerUpLeft size={12} />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    <div ref={threadEndRef} />
                  </div>
                )}
              </div>

              {/* TYPING INDICATOR */}
              {!convStatus.is_blocked && isPartnerTyping && (
                <div className="flex items-center gap-2 border-t border-slate-100 bg-white px-5 py-1.5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                  </span>
                  <span className="truncate">
                    {activeThread.name || "Participant"} is typing...
                  </span>
                </div>
              )}

              {/* SEND ERROR */}
              {!convStatus.is_blocked && sendError && (
                <div className="border-t border-red-100 bg-red-50 px-5 py-2.5 text-xs text-red-700">
                  {sendError}
                </div>
              )}

              {/* REPLYING BANNER */}
              {!convStatus.is_blocked && replyingTo && (
                <div className="flex items-center justify-between border-t border-emerald-100 bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
                  <div className="flex items-center gap-2 truncate min-w-0">
                    <CornerUpLeft size={14} className="text-emerald-600 shrink-0" />
                    <span className="font-semibold shrink-0">
                      {replyingTo.sender_type === "warehouse" || replyingTo.is_mine
                        ? "Replying to yourself"
                        : `Replying to ${activeThread.name}`}:
                    </span>
                    <span className="truncate italic text-emerald-700">
                      {replyingTo.message_content || replyingTo.message_text}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="p-1 text-emerald-600 hover:text-emerald-900 rounded-md transition cursor-pointer"
                    title="Cancel reply"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* MESSAGE COMPOSER */}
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
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <textarea
                      ref={textareaRef}
                      rows={2}
                      maxLength={5000}
                      value={inputMessage}
                      onChange={(e) => {
                        setInputMessage(e.target.value);
                        emitTyping(e.target.value);
                        clearSendError();
                      }}
                      onKeyDown={handleMessageKeyDown}
                      disabled={isSending}
                      placeholder="Write a message..."
                      className="max-h-32 min-h-[48px] w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-5 text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-[#0B5D1E] focus:ring-1 focus:ring-[#0B5D1E] disabled:bg-slate-50"
                    />

                    <div className="mt-1 flex justify-between gap-3 px-1">
                      <p className="text-[10px] text-slate-400">
                        Enter to send • Shift + Enter for a new line
                      </p>

                      <p
                        className={`text-[10px] ${
                          inputMessage.length > 4800 ? "text-red-500" : "text-slate-400"
                        }`}
                      >
                        {inputMessage.length}/5000
                      </p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!inputMessage.trim() || isSending}
                    className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B5D1E] px-4 text-sm font-normal text-white transition hover:bg-[#094d19] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    {isSending ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Send size={16} />
                    )}

                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>
              </form>
              )}
            </>
          )}
        </main>
      </div>

      <ProfanityWarningModal
        isOpen={profanityModal.isOpen}
        onClose={() => {
          setProfanityModal({ isOpen: false, message: "", detectedWords: [] });
          textareaRef.current?.focus();
        }}
        message={profanityModal.message}
        detectedWords={profanityModal.detectedWords}
        type="message"
      />
    </div>
  );
}
