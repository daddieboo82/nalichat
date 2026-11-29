import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Sparkles, Swords } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/AuthContext";
import ArtPostCard from "@/components/explore/ArtPostCard";
import PullToRefresh from "@/components/layout/PullToRefresh";
import UploadArtDialog from "@/components/explore/UploadArtDialog";
import AddToPlaylistDialog from "@/components/explore/AddToPlaylistDialog";
import TrackCommentsDialog from "@/components/explore/TrackCommentsDialog";
import { sounds } from "@/hooks/use-sound";
import { toast } from "sonner";
import { getLikeCount } from "@/lib/engagement";
import { trackProductEvent } from "@/lib/productAnalytics";
import AdSlot from "@/components/ads/AdSlot";

const MEDIUMS = ["all", "original", "remix", "cover", "beat", "production", "mixing", "mastering", "collab"];

async function listAllArtPosts(filter) {
  const rows = [];
  const pageSize = 200;
  for (let skip = 0; ; skip += pageSize) {
    const page = filter === "all"
      ? await base44.entities.ArtPost.list("-created_date", pageSize, skip)
      : await base44.entities.ArtPost.filter({ medium: filter }, "-created_date", pageSize, skip);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export default function Explore() {
  const location = useLocation();
  const navigate = useNavigate();
  // Use the already-resolved app-wide auth state instead of a fresh per-page
  // fetch — a local base44.auth.me() call left currentUser null for a brief
  // window on mount, wrongly redirecting logged-in users to login.
  const { user: currentUser, navigateToLogin } = useAuth();
  const urlParams = new URLSearchParams(window.location.search);
  const [filter, setFilter] = useState(urlParams.get("filter") || "all");
  const [search, setSearch] = useState(urlParams.get("search") || "");
  const [showUpload, setShowUpload] = useState(urlParams.get("upload") === "true");
  const [challengeUpload, setChallengeUpload] = useState(false);
  const [publishFile, setPublishFile] = useState(location.state?.publishFile || null);
  const [progressShare, setProgressShare] = useState(null);
  useEffect(() => {
    const intent = location.state?.progressShare;
    if (!intent || !currentUser?.id) return;
    if (intent.ownerId === currentUser.id && typeof intent.title === "string") {
      setProgressShare({ ownerId: currentUser.id, title: intent.title.slice(0, 200) });
      setShowUpload(true);
    }
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location.pathname, location.search, location.state, currentUser?.id, navigate]);


  useEffect(() => {
    if (!location.state?.publishFile) return;
    setPublishFile(location.state.publishFile);
    setShowUpload(true);
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location.pathname, location.search, location.state, navigate]);

  // Update URL when search or filter changes
  useEffect(() => {
    const params = new URLSearchParams();
    if (filter !== "all") params.set("filter", filter);
    if (search) params.set("search", search);
    
    const newUrl = `${window.location.pathname}${params.toString() ? '?' + params.toString() : ''}`;
    window.history.replaceState({}, '', newUrl);
  }, [filter, search]);
  const [selectedTrackForPlaylist, setSelectedTrackForPlaylist] = useState(null);
  const [commentTrack, setCommentTrack] = useState(null);
  const queryClient = useQueryClient();

  const { data: posts = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["artposts", filter, currentUser?.id],
    queryFn: async () => {
      const [rows, likedRes] = await Promise.all([
        listAllArtPosts(filter),
        currentUser
          ? base44.functions.invoke("listMyLikedPostIds", {})
          : Promise.resolve({ data: { post_ids: [] } }),
      ]);
      if (
        currentUser &&
        (
          likedRes?.data?.success !== true ||
          likedRes?.data?.userId !== currentUser?.id ||
          !Array.isArray(likedRes?.data?.post_ids) ||
          !likedRes.data.post_ids.every((id) => typeof id === "string" && id.trim())
        )
      ) {
        throw new Error(likedRes?.data?.error || "Liked track state was not confirmed.");
      }
      const likedIds = new Set(likedRes?.data?.post_ids || []);
      return rows.map((post) => ({
        ...post,
        liked_by: currentUser && likedIds.has(post.id) ? [currentUser.id] : [],
      }));
    },
  });

  const deletePost = useMutation({
    mutationFn: async (post) => {
      const res = await base44.functions.invoke("deleteArtPost", { postId: post.id });
      if (res?.data?.error) throw new Error(res.data.error);
      if (res?.data?.success !== true) {
        throw new Error("Track deletion was not confirmed.");
      }
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["artposts"] });
      queryClient.invalidateQueries({ queryKey: ["playlistTracks"] });
      queryClient.invalidateQueries({ queryKey: ["myPlaylists"] });
      toast.success("Track deleted");
    },
    onError: () => toast.error("Failed to delete track"),
  });

  const toggleLike = useMutation({
    mutationFn: async (post) => {
      if (!currentUser) return;
      const res = await base44.functions.invoke('toggleLike', { postId: post.id });
      if (res?.data?.error) throw new Error(res.data.error);
      if (
        res?.data?.success !== true ||
        res?.data?.userId !== currentUser.id ||
        res?.data?.post_id !== post.id ||
        typeof res?.data?.liked !== "boolean" ||
        !Number.isFinite(Number(res?.data?.likes)) ||
        Number(res.data.likes) < 0
      ) {
        throw new Error("Like update was not confirmed.");
      }
      return res.data;
    },
    // Optimistic update so the heart + count flip instantly
    onMutate: async (post) => {
      if (!currentUser) return;
      await queryClient.cancelQueries({ queryKey: ["artposts", filter, currentUser?.id] });
      const previous = queryClient.getQueryData(["artposts", filter, currentUser?.id]);
      const update = (old = []) => old.map(p => {
        if (p.id !== post.id) return p;
        const liked = p.liked_by?.includes(currentUser.id);
        const liked_by = liked
          ? p.liked_by.filter(id => id !== currentUser.id)
          : [...(p.liked_by || []), currentUser.id];
        return { ...p, liked_by, likes: liked_by.length };
      });
      queryClient.setQueryData(["artposts", filter, currentUser?.id], update);
      return { previous, filter };
    },
    onError: (_err, _post, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(
          ["artposts", ctx.filter, currentUser?.id],
          ctx.previous,
        );
      }
      toast.error("Couldn't update like. Please try again.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["artposts"] }),
  });

  const filtered = React.useMemo(() => posts.filter(p => {
    const matchesSearch = !search || String(p.title || '').toLowerCase().includes(search.toLowerCase()) ||
      String(p.creator_name || '').toLowerCase().includes(search.toLowerCase()) ||
      String(p.genre || '').toLowerCase().includes(search.toLowerCase()) ||
      (Array.isArray(p.tags) ? p.tags.some(t => String(t || '').toLowerCase().includes(search.toLowerCase())) : false);
    const matchesFilter = filter === "all" || p.medium === filter;
    return matchesSearch && matchesFilter;
  }), [posts, search, filter]);

  const featured = React.useMemo(() => filtered.filter(p => p?.featured || getLikeCount(p) > 5), [filtered]);
  const recent = filtered;

  return (
    <PullToRefresh
      onRefresh={() => queryClient.invalidateQueries({ queryKey: ["artposts"] })}
      className="nali-workspace nali-explore h-full overflow-y-auto bg-background"
    >
      {/* Hero */}
      <div className="nali-explore-header relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/25 via-background to-accent/15 px-4 pb-6 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-8 sm:pt-8">
        <div className="absolute -top-24 right-10 w-72 h-72 bg-primary/20 rounded-full blur-3xl animate-float-blob pointer-events-none" />
        <div className="absolute -bottom-24 left-10 w-72 h-72 bg-accent/20 rounded-full blur-3xl animate-float-blob pointer-events-none" style={{ animationDelay: "-7s" }} />
        <div className="relative mx-auto max-w-5xl">
          <div className="mb-4 flex flex-col items-start gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Sparkles className="w-5 h-5 text-primary" />
                <span className="text-xs text-primary font-semibold uppercase tracking-wider">Gallery</span>
              </div>
              <h1 className="inline-block font-heading text-2xl font-black tracking-tight text-gradient-animate sm:text-3xl">Explore & Discover</h1>
              <p className="text-muted-foreground text-sm mt-1">Tracks from producers worldwide</p>
            </div>
            <button
              onClick={() => {
                if (!currentUser) {
                  if (typeof navigateToLogin === "function") navigateToLogin();
                  else if (typeof base44?.auth?.redirectToLogin === "function") base44.auth.redirectToLogin();
                  else navigate("/login", { state: { returnTo: location.pathname + location.search } });
                  return;
                }
                setShowUpload(true);
              }}
              title="Release Track"
              aria-label="Release Track"
              className="ui-hover flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary to-accent px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 glow-primary shimmer-hover focus-visible:ring-2 focus-visible:ring-primary/50 sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              Release Track
            </button>
          </div>

          <button type="button" onClick={() => navigate('/battles')} className="mb-4 flex min-h-11 items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-bold text-foreground hover:bg-primary/20"><Swords className="h-4 w-4" /> Open Battle Arena</button>

          {currentUser && (
            <section className="mb-4 flex flex-col gap-3 rounded-2xl border border-primary/25 bg-card/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-heading text-sm font-bold">Creator challenge · Share a work in progress</h2>
                <p className="mt-1 text-sm text-muted-foreground">Post a beat, hook, or rough mix you own and tell listeners what you’d like feedback on.</p>
              </div>
              <button
                type="button"
                className="ui-hover min-h-11 shrink-0 rounded-xl border border-primary/40 bg-primary/10 px-4 text-sm font-semibold hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() => {
                  trackProductEvent("creator_challenge_open", { user_id: currentUser.id, source: "explore" });
                  setChallengeUpload(true);
                  setShowUpload(true);
                }}
              >
                Share a track
              </button>
            </section>
          )}

          {/* Search */}
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              id="explore-search"
              type="search"
              name="search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by title, artist, tag..."
              title="Search Tracks"
              aria-label="Search Tracks"
              className="nali-search-input w-full min-h-11 rounded-xl border border-border/80 bg-secondary/60 pl-9 pr-4 py-2.5 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-5 pb-[max(6rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-6">
        {/* Medium filters */}
        <div className="scrollbar-none no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-2">
          {MEDIUMS.map(m => (
            <button
              key={m}
              onClick={() => { sounds.click(); setFilter(m); }}
              title={`Filter by ${m}`}
              aria-label={`Filter by ${m}`}
              className={cn(
                "ui-hover min-h-11 shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold capitalize transition-colors focus-visible:ring-2 focus-visible:ring-primary/40",
                filter === m ? "bg-gradient-to-r from-primary to-accent text-primary-foreground shadow-md shadow-primary/30" : "bg-secondary text-muted-foreground hover:text-foreground"
              )}
            >
              {m === "all" ? "✨ All" : m}
            </button>
          ))}
        </div>

        {/* Featured row */}
        {featured.length > 0 && search === "" && (
          <div className="mb-8">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">🔥 Trending</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featured.slice(0, 3).map(post => (
                <ArtPostCard key={post.id} post={post} currentUser={currentUser} onLike={() => toggleLike.mutate(post)} onComment={setCommentTrack} onAddToPlaylist={setSelectedTrackForPlaylist} onDelete={() => deletePost.mutate(post)} large />
              ))}
            </div>
          </div>
        )}

        {/* In-feed ad — sits between Trending and Recent so it never
            interrupts the hero or the masonry flow */}
        <AdSlot slot="explore-feed" className="mb-6" />

        {/* All posts masonry grid */}
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            {search ? `Results for "${search}"${filter !== "all" ? ` in ${filter}` : ""}` : (filter !== "all" ? `${filter}s` : "Recent")}
          </h2>
          {isLoading ? (
            <div className="flex justify-center py-20">
              <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
            </div>
          ) : isError ? (
            <div className="ui-surface rounded-2xl border border-dashed border-border px-5 py-14 text-center text-muted-foreground sm:py-20" role="alert">
              <Sparkles className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-heading font-semibold text-foreground">Couldn&apos;t load tracks</p>
              <p className="text-sm mt-1">Check your connection and try again.</p>
              <button
                onClick={() => refetch()}
                className="ui-hover mt-4 min-h-11 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Retry
              </button>
            </div>
          ) : recent.length === 0 ? (
            <div className="ui-surface rounded-2xl border border-dashed border-border px-5 py-14 text-center text-muted-foreground sm:py-20">
              <Sparkles className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-heading font-semibold">No tracks yet</p>
              <p className="text-sm mt-1">Be the first to release your music!</p>
              <button onClick={() => {
                if (!currentUser) {
                  if (typeof navigateToLogin === "function") navigateToLogin();
                  else if (typeof base44?.auth?.redirectToLogin === "function") base44.auth.redirectToLogin();
                  else navigate("/login", { state: { returnTo: location.pathname + location.search } });
                  return;
                }
                setShowUpload(true);
              }} title="Release Now" aria-label="Release Now" className="ui-hover mt-4 min-h-11 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                Release Now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
              {recent.map(post => (
                <ArtPostCard 
                  key={post.id} 
                  post={post} 
                  currentUser={currentUser} 
                  onLike={() => toggleLike.mutate(post)}
                  onAddToPlaylist={setSelectedTrackForPlaylist}
                  onComment={setCommentTrack}
                  onDelete={() => deletePost.mutate(post)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Footer ad — kept inside the padded content stream so the page can
            always scroll past it, with clear space under the last card */}
        <AdSlot slot="explore-footer" className="mt-8" />
        <div className="h-12" aria-hidden="true" />
        </div>

        <UploadArtDialog key={currentUser?.id || "guest"} initialTitle={progressShare?.ownerId === currentUser?.id ? progressShare?.title : ""} sourceFile={publishFile} open={showUpload} onClose={() => { setShowUpload(false); setPublishFile(null); setChallengeUpload(false); setProgressShare(null); }} currentUser={currentUser} onSuccess={() => {
        if (challengeUpload) trackProductEvent("creator_challenge_publish", { user_id: currentUser?.id, source: "explore" });
        setChallengeUpload(false);
        setProgressShare(null);
        setShowUpload(false);
        setPublishFile(null);
        queryClient.invalidateQueries({ queryKey: ["artposts"] });
      }} />

      <AddToPlaylistDialog 
        trackId={selectedTrackForPlaylist}
        open={!!selectedTrackForPlaylist}
        onOpenChange={(open) => !open && setSelectedTrackForPlaylist(null)}
      />

      <TrackCommentsDialog
        post={commentTrack}
        currentUser={currentUser}
        open={!!commentTrack}
        onOpenChange={(open) => !open && setCommentTrack(null)}
      />
    </PullToRefresh>
  );
}