import React, { useState, useEffect, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  ExternalLink,
  Radio,
  Trash2
} from "lucide-react";
import "./headlinesCarousel.css";

const COMMENTS_STORAGE_KEY = "nagrikai-news-comments-v1";

// High-priority civic fallback news tailored for Greater Noida & NCR
const FALLBACK_CIVIC_HEADLINES = [
  {
    id: "fb-1",
    title: "Greater Noida Authority launches automated pothole identification & repair corridor",
    displayTitleHi: "ग्रेटर नोएडा प्राधिकरण ने स्वचालित गड्ढा पहचान और सड़क मरम्मत कॉरिडोर शुरू किया",
    url: "https://www.greaternoidaauthority.in",
    source: "Greater Noida Authority",
    category: "Roads & Transit",
    categoryHi: "सड़क और यातायात",
    pubDate: new Date().toISOString(),
    image: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&auto=format&fit=crop&q=80",
    description: "New AI-enabled sensor vans dispatched along major arterial roads in Alpha, Beta, and Pari Chowk to map pavement distress."
  },
  {
    id: "fb-2",
    title: "Noida-Greater Noida Expressway: New smart surveillance and speed monitoring operational",
    displayTitleHi: "नोएडा-ग्रेटर नोएडा एक्सप्रेसवे: नई स्मार्ट निगरानी और गति नियंत्रण प्रणाली सक्रिय",
    url: "https://timesofindia.indiatimes.com",
    source: "Times of India",
    category: "Civic Transit",
    categoryHi: "नागरिक पारगमन",
    pubDate: new Date(Date.now() - 3600000 * 3).toISOString(),
    image: "https://images.unsplash.com/photo-1506521781263-d8422e82f27a?w=800&auto=format&fit=crop&q=80",
    description: "Traffic police commission high-definition ANPR cameras to ensure seamless commute and rapid incident clearance."
  },
  {
    id: "fb-3",
    title: "UP Pollution Control Board implements dust suppression drives across construction zones",
    displayTitleHi: "यूपी प्रदूषण नियंत्रण बोर्ड ने निर्माण क्षेत्रों में धूल नियंत्रण अभियान लागू किया",
    url: "https://www.ndtv.com",
    source: "NDTV News",
    category: "Environment",
    categoryHi: "पर्यावरण",
    pubDate: new Date(Date.now() - 3600000 * 7).toISOString(),
    image: "https://images.unsplash.com/photo-1611273426858-450d8e3c9fce?w=800&auto=format&fit=crop&q=80",
    description: "Anti-smog guns and mechanical sweeping deployed across Sector 16, Delta, and Yamuna Expressway access routes."
  },
  {
    id: "fb-4",
    title: "Aqua Line Metro extension connecting Knowledge Park & Bodaki depot reaches approval stage",
    displayTitleHi: "एक्वा लाइन मेट्रो विस्तार: नॉलेज पार्क और बोड़ाकी डिपो कनेक्टिविटी को मंजूरी",
    url: "https://timesofindia.indiatimes.com",
    source: "Metro Rail News",
    category: "Infrastructure",
    categoryHi: "बुनियादी ढांचा",
    pubDate: new Date(Date.now() - 3600000 * 12).toISOString(),
    image: "https://images.unsplash.com/photo-1517649763962-0c623266ddc0?w=800&auto=format&fit=crop&q=80",
    description: "NMRC finalizes multimodal interchange plan to integrate suburban bus hubs with metro stations."
  },
  {
    id: "fb-5",
    title: "GNIDA fast-tracks decentralized waste management units across residential sectors",
    displayTitleHi: "जीएनआईडीए ने आवासीय क्षेत्रों में विकेंद्रीकृत कचरा प्रबंधन इकाइयों में तेजी लाई",
    url: "https://www.greaternoidaauthority.in",
    source: "Civic Intelligence",
    category: "Sanitation",
    categoryHi: "स्वच्छता",
    pubDate: new Date(Date.now() - 3600000 * 18).toISOString(),
    image: "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=800&auto=format&fit=crop&q=80",
    description: "Zero-landfill composting and smart bin monitoring initiated to elevate neighborhood cleanliness."
  }
];

function decodeHtmlEntities(str) {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function getBaseLikeCount(id = "") {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 97;
  }
  return 18 + (hash % 45);
}

export default function HeadlinesCarousel({
  language = "English",
  locationDetails = null,
  userName = "",
  notify = () => {}
}) {
  const [articles, setArticles] = useState(FALLBACK_CIVIC_HEADLINES);
  const [activeIndex, setActiveIndex] = useState(0);
  const [likedMap, setLikedMap] = useState({});
  const [savedMap, setSavedMap] = useState({});
  const [imgErrorMap, setImgErrorMap] = useState({});
  const [openCommentsMap, setOpenCommentsMap] = useState({});
  const [commentDrafts, setCommentDrafts] = useState({});
  const [commentsMap, setCommentsMap] = useState(() => {
    try {
      const saved = localStorage.getItem(COMMENTS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const trackRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(COMMENTS_STORAGE_KEY, JSON.stringify(commentsMap));
    } catch {
      // Ignore storage quota issues
    }
  }, [commentsMap]);

  useEffect(() => {
    let active = true;

    async function loadFeed() {
      const feeds = [
        "https://api.rss2json.com/v1/api.json?rss_url=https://timesofindia.indiatimes.com/rssfeeds/-2128838597.cms",
        "https://api.rss2json.com/v1/api.json?rss_url=https://feeds.feedburner.com/ndtvnews-india-news",
        "https://api.rss2json.com/v1/api.json?rss_url=https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms"
      ];

      for (const feedUrl of feeds) {
        try {
          const res = await fetch(feedUrl, { signal: AbortSignal.timeout(5000) });
          if (!res.ok) continue;

          const data = await res.json();
          if (data.status === "ok" && Array.isArray(data.items) && data.items.length > 0) {
            const mapped = data.items.slice(0, 6).map((item, index) => {
              let image = item.enclosure?.link || item.thumbnail || "";
              if (!image && item.description) {
                const match = item.description.match(/<img[^>]+src=["']([^"']+)["']/i);
                if (match) image = match[1];
              }

              const cleanDesc = (item.description || "")
                .replace(/<[^>]+>/g, "")
                .replace(/\s+/g, " ")
                .trim();

              const decodedTitle = decodeHtmlEntities(item.title);
              const sourceName = (data.feed?.title || "").includes("NDTV")
                ? "NDTV News"
                : "Times of India";

              return {
                id: item.guid || item.link || `rss-${index}`,
                title: decodedTitle,
                displayTitleHi: decodedTitle,
                url: item.link,
                source: sourceName,
                category: "Civic Update",
                categoryHi: "नागरिक समाचार",
                pubDate: item.pubDate || new Date().toISOString(),
                image: image || FALLBACK_CIVIC_HEADLINES[index % FALLBACK_CIVIC_HEADLINES.length].image,
                description: cleanDesc || "Click to explore verified dispatch details and field context from original publisher."
              };
            });

            if (active && mapped.length > 0) {
              setArticles(mapped);
              return;
            }
          }
        } catch (e) {
          console.warn("Feed attempt failed, trying next source:", e.message);
        }
      }

      if (active) {
        setArticles(FALLBACK_CIVIC_HEADLINES);
      }
    }

    loadFeed();
    const interval = setInterval(loadFeed, 10 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleScroll = () => {
    if (!trackRef.current) return;
    const { scrollLeft, clientWidth } = trackRef.current;
    if (clientWidth > 0) {
      const newIndex = Math.round(scrollLeft / clientWidth);
      if (newIndex !== activeIndex && newIndex >= 0 && newIndex < articles.length) {
        setActiveIndex(newIndex);
      }
    }
  };

  const scrollToSlide = (index) => {
    if (!trackRef.current) return;
    const clientWidth = trackRef.current.clientWidth;
    trackRef.current.scrollTo({
      left: index * clientWidth,
      behavior: "smooth"
    });
    setActiveIndex(index);
  };

  const toggleLike = (id) => {
    setLikedMap(prev => {
      const next = !prev[id];
      if (next && notify) notify("Liked post");
      return { ...prev, [id]: next };
    });
  };

  const toggleSave = (id) => {
    setSavedMap(prev => {
      const next = !prev[id];
      if (next && notify) notify("Story bookmarked");
      return { ...prev, [id]: next };
    });
  };

  const toggleComments = (id) => {
    setOpenCommentsMap(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleAddComment = (articleId) => {
    const raw = (commentDrafts[articleId] || "").trim();
    if (!raw) return;

    const cleanAuthor = (userName || "").trim() || (language === "Hindi" ? "नागरिक" : "Citizen");
    const newComment = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: cleanAuthor,
      text: raw,
      createdAt: new Date().toISOString()
    };

    setCommentsMap(prev => ({
      ...prev,
      [articleId]: [...(prev[articleId] || []), newComment]
    }));
    setCommentDrafts(prev => ({ ...prev, [articleId]: "" }));
    setOpenCommentsMap(prev => ({ ...prev, [articleId]: true }));
    if (notify) notify("Comment posted");
  };

  const handleDeleteComment = (articleId, commentId) => {
    setCommentsMap(prev => ({
      ...prev,
      [articleId]: (prev[articleId] || []).filter(c => c.id !== commentId)
    }));
  };

  const handleShare = async (article) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: article.title,
          url: article.url
        });
        return;
      } catch {
        // User cancelled or fallback
      }
    }
    try {
      await navigator.clipboard.writeText(article.url);
      if (notify) notify("Headline link copied to clipboard");
    } catch {
      window.open(article.url, "_blank");
    }
  };

  const formatTimeAgo = (dateStr) => {
    try {
      const diffMs = Date.now() - new Date(dateStr).getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return language === "Hindi" ? "अभी" : "Just now";
      if (diffMins < 60) return `${diffMins}m`;
      const diffHrs = Math.floor(diffMins / 60);
      if (diffHrs < 24) return `${diffHrs}h ago`;
      const diffDays = Math.floor(diffHrs / 24);
      return `${diffDays}d ago`;
    } catch {
      return language === "Hindi" ? "ताज़ा" : "Recent";
    }
  };

  const cityLabel = locationDetails?.city || locationDetails?.locality || "Greater Noida";

  return (
    <div className="ig-carousel-card">
      <div className="ig-carousel-header">
        <div className="ig-carousel-title-row">
          <span className="ig-live-pulse" />
          <span className="ig-carousel-title">
            {language === "Hindi" ? "ताज़ा सुर्खियाँ" : "CIVIC FEED · NEWS"}
          </span>
        </div>

        <div className="ig-slide-counter">
          {articles.length > 0 ? `${activeIndex + 1} / ${articles.length}` : "1 / 1"}
        </div>
      </div>

      <div className="ig-carousel-wrapper">
        {activeIndex > 0 && (
          <button
            type="button"
            className="ig-nav-btn prev"
            onClick={() => scrollToSlide(activeIndex - 1)}
            aria-label="Previous news post"
          >
            <ChevronLeft size={18} />
          </button>
        )}

        {activeIndex < articles.length - 1 && (
          <button
            type="button"
            className="ig-nav-btn next"
            onClick={() => scrollToSlide(activeIndex + 1)}
            aria-label="Next news post"
          >
            <ChevronRight size={18} />
          </button>
        )}

        <div
          className="ig-carousel-track"
          ref={trackRef}
          onScroll={handleScroll}
        >
          {articles.map((article, idx) => {
            const postId = article.id || `slide-${idx}`;
            const isLiked = Boolean(likedMap[postId]);
            const isSaved = Boolean(savedMap[postId]);
            const hasImgError = Boolean(imgErrorMap[postId]);
            const postComments = commentsMap[postId] || [];
            const commentsOpen = Boolean(openCommentsMap[postId]);
            const draftText = commentDrafts[postId] || "";
            const authorInitial = (article.source || "N")[0].toUpperCase();
            const likeCount = getBaseLikeCount(postId) + (isLiked ? 1 : 0);
            const categoryLabel = language === "Hindi" && article.categoryHi
              ? article.categoryHi
              : article.category;
            const titleText = language === "Hindi" && article.displayTitleHi
              ? article.displayTitleHi
              : article.title;

            return (
              <article key={postId} className="ig-post-slide">
                {/* Instagram Post Header */}
                <div className="ig-post-top">
                  <div className="ig-post-author">
                    <div className="ig-story-ring">
                      <div className="ig-author-avatar">{authorInitial}</div>
                    </div>
                    <div className="ig-author-info">
                      <span className="ig-author-name">{article.source}</span>
                      <span className="ig-post-time">{cityLabel} · {formatTimeAgo(article.pubDate)}</span>
                    </div>
                  </div>

                  <span className="ig-category-tag">{categoryLabel}</span>
                </div>

                {/* 16:9 Media (double-click to like) */}
                <div
                  className="ig-post-media"
                  onDoubleClick={() => {
                    if (!isLiked) toggleLike(postId);
                  }}
                >
                  {article.image && !hasImgError ? (
                    <>
                      <img
                        src={article.image}
                        alt={article.title}
                        className="ig-post-image"
                        loading="lazy"
                        onError={() => setImgErrorMap(prev => ({ ...prev, [postId]: true }))}
                      />
                      <div className="ig-image-gradient" />
                    </>
                  ) : (
                    <div className="ig-fallback-banner">
                      <div className="ig-fallback-icon">
                        <Radio size={20} />
                      </div>
                      <span className="ig-fallback-text">NagrikAI Civic News</span>
                    </div>
                  )}
                </div>

                {/* Instagram Action Row: Like, Comment, Share on left · Save on right */}
                <div className="ig-post-actions">
                  <div className="ig-actions-left">
                    <button
                      type="button"
                      className={`ig-action-btn ${isLiked ? "liked" : ""}`}
                      onClick={() => toggleLike(postId)}
                      title="Like post"
                      aria-label="Like"
                    >
                      <Heart
                        size={19}
                        fill={isLiked ? "#ef4444" : "none"}
                        color={isLiked ? "#ef4444" : "currentColor"}
                      />
                    </button>

                    <button
                      type="button"
                      className={`ig-action-btn ${commentsOpen ? "comment-active" : ""}`}
                      onClick={() => toggleComments(postId)}
                      title="Comments"
                      aria-label="Comment on post"
                    >
                      <MessageCircle size={19} />
                    </button>

                    <button
                      type="button"
                      className="ig-action-btn"
                      onClick={() => handleShare(article)}
                      title="Share story"
                      aria-label="Share"
                    >
                      <Send size={18} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`ig-action-btn ${isSaved ? "saved" : ""}`}
                    onClick={() => toggleSave(postId)}
                    title="Bookmark story"
                    aria-label="Bookmark"
                  >
                    <Bookmark
                      size={19}
                      fill={isSaved ? "#0f9f76" : "none"}
                      color={isSaved ? "#0f9f76" : "currentColor"}
                    />
                  </button>
                </div>

                {/* Likes & Caption */}
                <div className="ig-post-body">
                  <div className="ig-likes-line">
                    {likeCount} {likeCount === 1 ? "like" : "likes"}
                    {postComments.length > 0 && ` · ${postComments.length} ${postComments.length === 1 ? "comment" : "comments"}`}
                  </div>

                  <p className="ig-caption-line">
                    <strong className="ig-caption-author">{article.source}</strong>{" "}
                    {titleText}
                  </p>

                  {article.description && (
                    <p className="ig-post-snippet">{article.description}</p>
                  )}

                  <div className="ig-post-links-row">
                    <button
                      type="button"
                      className="ig-comments-toggle-link"
                      onClick={() => toggleComments(postId)}
                    >
                      {commentsOpen
                        ? (language === "Hindi" ? "टिप्पणियाँ छुपाएँ" : "Hide comments")
                        : postComments.length > 0
                          ? `View all ${postComments.length} ${postComments.length === 1 ? "comment" : "comments"}`
                          : (language === "Hindi" ? "टिप्पणी जोड़ें" : "Add a comment...")}
                    </button>

                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ig-read-link"
                    >
                      {language === "Hindi" ? "पूरी खबर पढ़ें" : "Read article"}
                      <ExternalLink size={11} />
                    </a>
                  </div>

                  {/* Latest comment preview when collapsed */}
                  {!commentsOpen && postComments.length > 0 && (
                    <div
                      className="ig-comment-preview"
                      onClick={() => toggleComments(postId)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") toggleComments(postId);
                      }}
                    >
                      <b>{postComments[postComments.length - 1].author}</b>{" "}
                      <span>{postComments[postComments.length - 1].text}</span>
                    </div>
                  )}

                  {/* Expanded Comments Thread & Composer */}
                  {commentsOpen && (
                    <div className="ig-comments-drawer">
                      {postComments.length === 0 ? (
                        <p className="ig-no-comments">
                          {language === "Hindi"
                            ? "अभी तक कोई टिप्पणी नहीं है। अपनी राय साझा करें!"
                            : "No comments yet. Be the first citizen to comment!"}
                        </p>
                      ) : (
                        <div className="ig-comments-list">
                          {postComments.map(comment => (
                            <div key={comment.id} className="ig-comment-row">
                              <div className="ig-comment-content">
                                <span className="ig-comment-author">{comment.author}</span>
                                <span className="ig-comment-text">{comment.text}</span>
                                <small className="ig-comment-time">{formatTimeAgo(comment.createdAt)}</small>
                              </div>
                              <button
                                type="button"
                                className="ig-comment-delete"
                                onClick={() => handleDeleteComment(postId, comment.id)}
                                title="Delete comment"
                                aria-label="Delete comment"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <form
                        className="ig-comment-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleAddComment(postId);
                        }}
                      >
                        <input
                          type="text"
                          value={draftText}
                          onChange={(e) => setCommentDrafts(prev => ({ ...prev, [postId]: e.target.value }))}
                          placeholder={language === "Hindi" ? "टिप्पणी लिखें..." : "Add a comment..."}
                          maxLength={220}
                          aria-label="Add a comment"
                        />
                        <button
                          type="submit"
                          disabled={!draftText.trim()}
                        >
                          {language === "Hindi" ? "पोस्ट" : "Post"}
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {articles.length > 1 && (
        <div className="ig-dots-row">
          {articles.map((_, i) => (
            <button
              type="button"
              key={i}
              className={`ig-dot ${i === activeIndex ? "active" : ""}`}
              onClick={() => scrollToSlide(i)}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
