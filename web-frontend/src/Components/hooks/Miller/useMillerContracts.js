import { useCallback, useRef, useState } from "react";
import useApi from "../useApi";

const BASE = "/miller/contracts";

function unwrap(response) {
  if (
    response
    && typeof response === "object"
    && Object.prototype.hasOwnProperty.call(response, "data")
  ) {
    return response.data;
  }

  return response;
}

function asList(value) {
  const data = unwrap(value);

  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.items)) {
    return data.items;
  }

  if (Array.isArray(data?.results)) {
    return data.results;
  }

  return [];
}

function errorPayload(error) {
  if (error?.response?.data) {
    return error.response.data;
  }

  if (
    error?.data
    && typeof error.data === "object"
  ) {
    return error.data;
  }

  return typeof error === "object" && error
    ? error
    : {};
}

function errorMessage(
  error,
  fallback = "Something went wrong."
) {
  const payload = errorPayload(error);

  if (
    typeof payload?.message === "string"
    && payload.message.trim()
  ) {
    return payload.message.trim();
  }

  if (
    typeof payload?.detail === "string"
    && payload.detail.trim()
  ) {
    return payload.detail.trim();
  }

  if (
    typeof error?.message === "string"
    && error.message.trim()
  ) {
    return error.message.trim();
  }

  return fallback;
}

function isProfanity(value) {
  const data = unwrap(value);

  return Boolean(
    data
    && (
      data.code === "PROFANITY_DETECTED"
      || data.blocked === true
    )
  );
}

function queryString(filters = {}) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(
    ([key, value]) => {
      if (
        value === undefined
        || value === null
        || value === ""
      ) {
        return;
      }

      params.set(
        key,
        String(value)
      );
    }
  );

  const query = params.toString();

  return query
    ? `?${query}`
    : "";
}

export default function useMillerContracts() {
  const {
    request,
  } = useApi();

  // =========================================================
  // LIST STATE
  // =========================================================

  const [
    biddingOffers,
    setBiddingOffers,
  ] = useState([]);

  const [
    branches,
    setBranches,
  ] = useState([]);

  const [
    postings,
    setPostings,
  ] = useState([]);

  const [
    currentContracts,
    setCurrentContracts,
  ] = useState([]);

  const [
    messageThreads,
    setMessageThreads,
  ] = useState([]);

  const [
    messages,
    setMessages,
  ] = useState([]);

  // =========================================================
  // SELECTED RECORD STATE
  // =========================================================

  const [
    selectedBidding,
    setSelectedBidding,
  ] = useState(null);

  const [
    selectedPosting,
    setSelectedPosting,
  ] = useState(null);

  const [
    selectedApplication,
    setSelectedApplication,
  ] = useState(null);

  const [
    selectedContract,
    setSelectedContract,
  ] = useState(null);

  const [
    selectedMessageThread,
    setSelectedMessageThread,
  ] = useState(null);

  // =========================================================
  // GENERAL STATE
  // =========================================================

  const [
    isLoading,
    setIsLoading,
  ] = useState(false);

  const lastErrorRef = useRef("");

  const [
    isSaving,
    setIsSaving,
  ] = useState(false);

  const [
    isLoadingMessages,
    setIsLoadingMessages,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  const [
    profanityBlock,
    setProfanityBlock,
  ] = useState({
    open: false,
    message: "",
  });

  // =========================================================
  // COMMON HELPERS
  // =========================================================

  const clearError = useCallback(
    () => {
      setError("");
    },
    []
  );

  const clearProfanityBlock = useCallback(
    () => {
      setProfanityBlock({
        open: false,
        message: "",
      });
    },
    []
  );

  const showProfanityBlock = useCallback(
    (payload = {}) => {
      setProfanityBlock({
        open: true,
        message:
          payload?.message
          || "Your message contains language that is not allowed under GrainRise communication guidelines.",
      });
    },
    []
  );

  const runRead = useCallback(
    async (
      endpoint,
      onSuccess = null,
      options = false
    ) => {
      const opts = typeof options === "boolean"
        ? { messageLoading: options, silent: false }
        : { messageLoading: false, silent: false, ...(options || {}) };

      if (!opts.silent) {
        if (opts.messageLoading) {
          setIsLoadingMessages(true);
        } else {
          setIsLoading(true);
        }
      }

      lastErrorRef.current = "";
      setError("");

      try {
        const response = await request(
          endpoint,
          {
            method: "GET",
            throwOnError: true,
          }
        );

        const data = unwrap(response);

        if (onSuccess) {
          onSuccess(data);
        }

        return data;
      } catch (err) {
        const msg = errorMessage(
          err,
          "Unable to load Contracts data."
        );
        lastErrorRef.current = msg;
        setError(msg);

        return null;
      } finally {
        if (!opts.silent) {
          if (opts.messageLoading) {
            setIsLoadingMessages(false);
          } else {
            setIsLoading(false);
          }
        }
      }
    },
    [
      request,
    ]
  );

  const runWrite = useCallback(
    async (
      endpoint,
      method = "POST",
      body = undefined
    ) => {
      setIsSaving(true);
      lastErrorRef.current = "";
      setError("");

      try {
        const response = await request(
          endpoint,
          {
            method,
            body,
            throwOnError: true,
          }
        );

        const data = unwrap(response);

        if (isProfanity(data)) {
          showProfanityBlock(data);

          return {
            ...data,
            success: false,
            blocked: true,
            code: "PROFANITY_DETECTED",
          };
        }

        return data;
      } catch (err) {
        const payload = errorPayload(err);

        if (isProfanity(payload)) {
          showProfanityBlock(payload);

          lastErrorRef.current = "";
          setError("");

          return {
            success: false,
            blocked: true,
            code: "PROFANITY_DETECTED",
            message:
              payload?.message
              || "Your message contains language that is not allowed under GrainRise communication guidelines.",
          };
        }

        const msg = errorMessage(
          err,
          "Unable to complete the Contracts request."
        );
        lastErrorRef.current = msg;
        setError(msg);

        return null;
      } finally {
        setIsSaving(false);
      }
    },
    [
      request,
      showProfanityBlock,
    ]
  );

  // =========================================================
  // OWNED BRANCHES
  // =========================================================

  const loadBranches = useCallback(async () => {
    try {
      const response = await request(`${BASE}/branches/`, {
        method: "GET",
        throwOnError: true,
      });
      const list = asList(response);
      setBranches(list);
      return list;
    } catch {
      return [];
    }
  }, [request]);

  // =========================================================
  // BIDDING OFFERS
  // =========================================================

  const loadBiddingOffers = useCallback(
    async (
      filters = {}
    ) => {
      const query = queryString({
        branch_id:
          filters.branch_id,

        search:
          filters.search,

        product_type:
          filters.product_type,

        rice_variety:
          filters.rice_variety,

        farmer_location:
          filters.farmer_location,

        status:
          filters.status,

        bidding_deadline:
          filters.bidding_deadline,

        sort_by:
          filters.sort_by,
      });

      return runRead(
        `${BASE}/bidding-offers/${query}`,
        (data) => {
          setBiddingOffers(
            asList(data)
          );
        }
      );
    },
    [
      runRead,
    ]
  );

  const loadBiddingDetails = useCallback(
    async (
      biddingId,
      { silent = false } = {}
    ) => {
      if (!biddingId) {
        return null;
      }

      return runRead(
        `${BASE}/bidding-offers/${biddingId}/`,
        setSelectedBidding,
        { silent }
      );
    },
    [
      runRead,
    ]
  );

  const submitOffer = useCallback(
    async (
      biddingId,
      payload,
      { skipRefresh = false } = {}
    ) => {
      if (!biddingId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/bidding-offers/${biddingId}/submit-offer/`,
        "POST",
        payload
      );

      if (
        result
        && !result.blocked
        && !skipRefresh
      ) {
        await Promise.all([
          loadBiddingOffers(),
          loadBiddingDetails(biddingId),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadBiddingOffers,
      loadBiddingDetails,
    ]
  );

  const editOffer = useCallback(
    async (
      offerId,
      payload,
      biddingId = null,
      { skipRefresh = false } = {}
    ) => {
      if (!offerId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/offers/${offerId}/`,
        "PATCH",
        payload
      );

      if (result && !skipRefresh) {
        await Promise.all([
          loadBiddingOffers(),
          biddingId ? loadBiddingDetails(biddingId) : Promise.resolve(),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadBiddingOffers,
      loadBiddingDetails,
    ]
  );

  const withdrawOffer = useCallback(
    async (
      offerId,
      biddingId = null,
      withdrawalReason = "",
      { skipRefresh = false } = {}
    ) => {
      if (!offerId) {
        return null;
      }

      const body = String(withdrawalReason || "").trim()
        ? { withdrawal_reason: String(withdrawalReason).trim() }
        : {};

      const result = await runWrite(
        `${BASE}/offers/${offerId}/withdraw/`,
        "POST",
        body
      );

      if (result && !skipRefresh) {
        await Promise.all([
          loadBiddingOffers(),
          biddingId ? loadBiddingDetails(biddingId) : Promise.resolve(),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadBiddingOffers,
      loadBiddingDetails,
    ]
  );

  // =========================================================
  // POSTINGS
  // =========================================================

  const loadPostings = useCallback(
    async (
      filters = {}
    ) => {
      const query = queryString({
        branch_id:
          filters.branch_id,

        search:
          filters.search,

        status:
          filters.status,

        product_type:
          filters.product_type,

        rice_variety:
          filters.rice_variety,

        year:
          filters.year,

        month:
          filters.month,

        sort_by:
          filters.sort_by,
      });

      return runRead(
        `${BASE}/postings/${query}`,
        (data) => {
          setPostings(
            asList(data)
          );
        }
      );
    },
    [
      runRead,
    ]
  );

  const createPosting = useCallback(
    async (
      payload,
      { skipRefresh = false } = {}
    ) => {
      const result = await runWrite(
        `${BASE}/postings/`,
        "POST",
        payload
      );

      if (result && !skipRefresh) {
        await loadPostings();
      }

      return result;
    },
    [
      runWrite,
      loadPostings,
    ]
  );

  const loadPostingDetails = useCallback(
    async (
      postingId,
      filters = {},
      { silent = false } = {}
    ) => {
      if (!postingId) {
        return null;
      }

      const query = queryString({
        search:
          filters.search,

        application_status:
          filters.application_status,

        farmer_location:
          filters.farmer_location,

        sort_by:
          filters.sort_by,
      });

      return runRead(
        `${BASE}/postings/${postingId}/${query}`,
        setSelectedPosting,
        { silent }
      );
    },
    [
      runRead,
    ]
  );

  const editPosting = useCallback(
    async (
      postingId,
      payload,
      { skipRefresh = false } = {}
    ) => {
      if (!postingId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/postings/${postingId}/`,
        "PATCH",
        payload
      );

      if (result && !skipRefresh) {
        await Promise.all([
          loadPostings(),
          loadPostingDetails(postingId),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadPostings,
      loadPostingDetails,
    ]
  );

  const closePosting = useCallback(
    async (
      postingId,
      { skipRefresh = false } = {}
    ) => {
      if (!postingId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/postings/${postingId}/close/`,
        "POST"
      );

      if (result && !skipRefresh) {
        await Promise.all([
          loadPostings(),
          loadPostingDetails(postingId),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadPostings,
      loadPostingDetails,
    ]
  );

  // =========================================================
  // CURRENT CONTRACTS
  // =========================================================

  const loadCurrentContracts = useCallback(
    async (
      filters = {}
    ) => {
      const query = queryString({
        search:
          filters.search,

        status:
          filters.status,

        product_type:
          filters.product_type,

        rice_variety:
          filters.rice_variety,

        year:
          filters.year,

        month:
          filters.month,

        sort_by:
          filters.sort_by,
      });

      return runRead(
        `${BASE}/current/${query}`,
        (data) => {
          setCurrentContracts(
            asList(data)
          );
        }
      );
    },
    [
      runRead,
    ]
  );

  const loadContractDetails = useCallback(
    async (
      contractId
    ) => {
      if (!contractId) {
        return null;
      }

      return runRead(
        `${BASE}/current/${contractId}/`,
        (data) => {
          setSelectedContract(
            data?.contract
            || data
          );
        }
      );
    },
    [
      runRead,
    ]
  );

  const signContract = useCallback(
    async (
      contractId,
      millerSignaturePath
    ) => {
      if (!contractId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/current/${contractId}/sign/`,
        "POST",
        {
          miller_signature_path:
            millerSignaturePath,
        }
      );

      if (result) {
        await Promise.all([
          loadContractDetails(contractId),
          loadCurrentContracts(),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadContractDetails,
      loadCurrentContracts,
    ]
  );

  const markContractCompleted = useCallback(
    async (
      contractId
    ) => {
      if (!contractId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/current/${contractId}/complete/`,
        "POST"
      );

      if (result) {
        await Promise.all([
          loadContractDetails(contractId),
          loadCurrentContracts(),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadContractDetails,
      loadCurrentContracts,
    ]
  );

  const requestVoid = useCallback(
    async (
      contractId,
      {
        voidReason,
        voidRemarks = "",
      } = {}
    ) => {
      if (!contractId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/current/${contractId}/void-request/`,
        "POST",
        {
          void_reason:
            voidReason,

          void_remarks:
            voidRemarks,
        }
      );

      if (result) {
        await Promise.all([
          loadContractDetails(contractId),
          loadCurrentContracts(),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadContractDetails,
      loadCurrentContracts,
    ]
  );

  // =========================================================
  // FARMER APPLICATIONS
  // =========================================================

  const loadApplicationDetails = useCallback(
    async (
      applicationId,
      { silent = false } = {}
    ) => {
      if (!applicationId) {
        return null;
      }

      return runRead(
        `${BASE}/applications/${applicationId}/`,
        (data) => {
          setSelectedApplication(
            data?.application
            || data
          );
        },
        { silent }
      );
    },
    [
      runRead,
    ]
  );

  const startApplicationReview = useCallback(
    async (
      applicationId,
      postingId = null,
      { skipRefresh = false } = {}
    ) => {
      if (!applicationId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/applications/${applicationId}/review/`,
        "POST"
      );

      if (result && !skipRefresh) {
        await Promise.all([
          loadApplicationDetails(applicationId),
          postingId ? loadPostingDetails(postingId) : Promise.resolve(),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadApplicationDetails,
      loadPostingDetails,
    ]
  );

  const approveApplication = useCallback(
    async (
      applicationId,
      payload = {},
      postingId = null,
      { skipRefresh = false } = {}
    ) => {
      if (!applicationId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/applications/${applicationId}/approve/`,
        "POST",
        payload
      );

      if (result) {
        setSelectedApplication(
          null
        );

        if (!skipRefresh) {
          await Promise.all([
            postingId ? loadPostingDetails(postingId) : Promise.resolve(),
            loadPostings(),
          ]);
        }
      }

      return result;
    },
    [
      runWrite,
      loadPostingDetails,
      loadPostings,
    ]
  );

  const declineApplication = useCallback(
    async (
      applicationId,
      {
        declineReason,
        declineRemarks = "",
      } = {},
      postingId = null,
      { skipRefresh = false } = {}
    ) => {
      if (!applicationId) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/applications/${applicationId}/decline/`,
        "POST",
        {
          decline_reason:
            declineReason,

          decline_remarks:
            declineRemarks,
        }
      );

      if (result && !skipRefresh) {
        await Promise.all([
          loadApplicationDetails(applicationId),
          postingId ? loadPostingDetails(postingId) : Promise.resolve(),
          loadPostings(),
        ]);
      }

      return result;
    },
    [
      runWrite,
      loadApplicationDetails,
      loadPostingDetails,
      loadPostings,
    ]
  );

  // =========================================================
  // MESSAGES
  // =========================================================

  const loadMessageThreads = useCallback(
    async (
      filters = {}
    ) => {
      const query = queryString({
        search:
          filters.search,
      });

      return runRead(
        `${BASE}/messages/threads/${query}`,
        (data) => {
          setMessageThreads(
            asList(data)
          );
        },
        true
      );
    },
    [
      runRead,
    ]
  );

  const loadMessages = useCallback(
    async ({
      farmerUserId,
      referenceType,
      referenceId,
    } = {}) => {
      if (
        !farmerUserId
        || !referenceType
        || !referenceId
      ) {
        setMessages([]);
        return null;
      }

      const query = queryString({
        farmer_user_id:
          farmerUserId,

        reference_type:
          referenceType,

        reference_id:
          referenceId,
      });

      return runRead(
        `${BASE}/messages/conversation/${query}`,
        (data) => {
          setMessages(
            asList(data)
          );
        },
        true
      );
    },
    [
      runRead,
    ]
  );

  const selectMessageThread = useCallback(
    async (
      thread
    ) => {
      if (!thread) {
        setSelectedMessageThread(
          null
        );

        setMessages([]);

        return null;
      }

      setSelectedMessageThread(
        thread
      );

      return loadMessages({
        farmerUserId:
          thread.farmer_user_id,

        referenceType:
          thread.reference_type,

        referenceId:
          thread.reference_id,
      });
    },
    [
      loadMessages,
    ]
  );

  const sendMessage = useCallback(
    async (
      messageText,
      thread = selectedMessageThread
    ) => {
      const cleanMessage = String(
        messageText || ""
      ).trim();

      if (
        !thread
        || !cleanMessage
      ) {
        return null;
      }

      const result = await runWrite(
        `${BASE}/messages/send/`,
        "POST",
        {
          farmer_user_id:
            thread.farmer_user_id,

          reference_type:
            thread.reference_type,

          reference_id:
            thread.reference_id,

          message_text:
            cleanMessage,
        }
      );

      if (
        result
        && !result.blocked
      ) {
        await loadMessages({
          farmerUserId:
            thread.farmer_user_id,

          referenceType:
            thread.reference_type,

          referenceId:
            thread.reference_id,
        });

        await loadMessageThreads();
      }

      return result;
    },
    [
      runWrite,
      selectedMessageThread,
      loadMessages,
      loadMessageThreads,
    ]
  );

  const clearMessageConversation = useCallback(
    () => {
      setSelectedMessageThread(
        null
      );

      setMessages([]);
    },
    []
  );

  return {
    // ========================================================
    // LIST DATA
    // ========================================================

    biddingOffers,
    branches,
    postings,
    currentContracts,
    messageThreads,
    messages,

    // ========================================================
    // SELECTED DATA
    // ========================================================

    selectedBidding,
    selectedPosting,
    selectedApplication,
    selectedContract,
    selectedMessageThread,

    // ========================================================
    // UI STATE
    // ========================================================

    isLoading,
    isSaving,
    isLoadingMessages,
    error,
    profanityBlock,

    // ========================================================
    // COMMON
    // ========================================================

    clearError,
    clearProfanityBlock,

    // ========================================================
    // OWNED BRANCHES
    // ========================================================

    loadBranches,

    // ========================================================
    // BIDDING OFFERS
    // ========================================================

    loadBiddingOffers,
    loadBiddingDetails,
    submitOffer,
    editOffer,
    withdrawOffer,

    // ========================================================
    // POSTINGS
    // ========================================================

    loadPostings,
    createPosting,
    loadPostingDetails,
    editPosting,
    closePosting,

    // ========================================================
    // FARMER APPLICATIONS
    // ========================================================

    loadApplicationDetails,
    startApplicationReview,
    approveApplication,
    declineApplication,

    // ========================================================
    // CURRENT CONTRACTS
    // ========================================================

    loadCurrentContracts,
    loadContractDetails,
    signContract,
    markContractCompleted,
    requestVoid,

    // ========================================================
    // MESSAGES
    // ========================================================

    loadMessageThreads,
    loadMessages,
    selectMessageThread,
    sendMessage,
    clearMessageConversation,
    getLastError: () => lastErrorRef.current,
  };
}