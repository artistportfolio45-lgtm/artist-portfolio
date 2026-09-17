// pages/public/HomePage.jsx
// Landing page: hero + featured artworks + about preview + CTA

import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import PublicLayout from "../../components/public/PublicLayout";
import ArtworkCard from "../../components/public/ArtworkCard";
import ArtworkMasonry from "../../components/public/ArtworkMasonry";
import ArtworkPreviewModal from "../../components/public/ArtworkPreviewModal";
import HomeHero from "../../components/public/HomeHero";
import { publicDataAPI } from "../../services/publicData";
import { subscribeToArtworkRefresh } from "../../services/artworkRefresh";
import { useSettings } from "../../hooks/useSettings";
import { clearHomeRestoreState, readHomeRestoreState, saveHomeRestoreState } from "../../utils/homeRestore";

const HomePage = () => {
  const { settings } = useSettings();
  const [featured, setFeatured] = useState([]);
  const [latestArtworks, setLatestArtworks] = useState([]);
  const [latestLoading, setLatestLoading] = useState(true);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [featuredPreview, setFeaturedPreview] = useState(null);
  const requestIdRef = useRef(0);
  const recentAdditionsArtworkIdsKey = JSON.stringify(settings?.recentAdditionsArtworkIds || []);

  const fetchHomeData = useCallback(() => {
    const requestId = ++requestIdRef.current;
    setLatestLoading(true);
    setFeaturedLoading(true);
    const selectedRecentArtworkIds = settings?.recentAdditionsArtworkIds || [];
    const recentAdditionsParams = selectedRecentArtworkIds.length
      // A deliberate Admin selection is not a preview: request one slot for
      // every selected artwork so the Home page renders the complete set.
      ? { ids: selectedRecentArtworkIds, limit: selectedRecentArtworkIds.length }
      : { limit: 9 };

    Promise.allSettled([
      publicDataAPI.getArtworks({ featured: "true", limit: 6 }),
      publicDataAPI.getArtworks(recentAdditionsParams),
      publicDataAPI.getProfile(),
    ])
      .then(([featuredRes, latestRes, profileRes]) => {
        if (requestId !== requestIdRef.current) return;
        if (featuredRes.status === "fulfilled") {
          setFeatured(featuredRes.value.items || []);
        }

        if (latestRes.status === "fulfilled") {
          setLatestArtworks(latestRes.value.items || []);
        }

        if (profileRes.status === "fulfilled") {
          setProfile(profileRes.value);
        }
      })
      .catch(console.error)
      .finally(() => {
        if (requestId === requestIdRef.current) {
          setLatestLoading(false);
          setFeaturedLoading(false);
        }
      });
  }, [recentAdditionsArtworkIdsKey]);

  useEffect(() => {
    fetchHomeData();
    return subscribeToArtworkRefresh(fetchHomeData);
  }, [fetchHomeData]);

  const featuredCarouselRef = useRef(null);
  const homeRestoreRequestedRef = useRef(false);

  const saveHomePosition = useCallback(() => {
    saveHomeRestoreState({
      scrollY: window.scrollY,
      featuredScrollLeft: featuredCarouselRef.current?.scrollLeft || 0,
    });
  }, []);

  useLayoutEffect(() => {
    if (featuredLoading || featured.length === 0 || homeRestoreRequestedRef.current) return;
    const saved = readHomeRestoreState();
    if (!saved) return;

    homeRestoreRequestedRef.current = true;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: Math.max(0, Number(saved.scrollY) || 0), left: 0, behavior: "auto" });
      if (featuredCarouselRef.current) {
        featuredCarouselRef.current.scrollLeft = Math.max(0, Number(saved.featuredScrollLeft) || 0);
      }
      clearHomeRestoreState();
    });
    return () => cancelAnimationFrame(frame);
  }, [featured.length, featuredLoading]);

  useEffect(() => {
    const carousel = featuredCarouselRef.current;
    if (!carousel || featuredLoading || featured.length === 0) return undefined;

    const handleFeaturedWheel = (event) => {
      // The carousel owns wheel movement while the pointer is over it. This
      // prevents a horizontal mouse/trackpad gesture from also moving the
      // document vertically. Outside this element, the page remains native.
      const rawDelta = event.deltaX || event.deltaY;
      if (!rawDelta) return;
      const delta = event.deltaMode === 1 ? rawDelta * 16 : rawDelta;
      const maxScrollLeft = carousel.scrollWidth - carousel.clientWidth;
      event.preventDefault();
      carousel.scrollLeft = Math.max(
        0,
        Math.min(maxScrollLeft, carousel.scrollLeft + delta),
      );
    };

    // A direct non-passive listener is required for preventDefault() to keep
    // document scrolling outside this horizontal interaction.
    carousel.addEventListener("wheel", handleFeaturedWheel, { passive: false });
    return () => carousel.removeEventListener("wheel", handleFeaturedWheel);
  }, [featured.length, featuredLoading]);

  return (
    <PublicLayout>
      {/* Shared responsive Hero: configured independently from artwork lists */}
      <HomeHero settings={settings} />

      {/* ── Featured Artworks ─────────────────────────────────── */}
      <section className="featured-artworks section bg-ivory" aria-label="Featured Artworks">
        <div className="container-site">
          <div className="mb-8 text-center md:mb-12">
            <p className="eyebrow mb-3">Curated Selection</p>
            <h2 className="font-display text-3xl font-light text-charcoal md:text-5xl">
              Featured Works
            </h2>
          </div>

          {featuredLoading ? (
            <div role="status" aria-label="Loading featured artworks" className="flex gap-3 overflow-hidden md:gap-4">
              {[0, 1, 2].map((item) => <div key={item} className="aspect-[4/3] w-[74%] flex-none animate-pulse bg-charcoal/5 sm:w-[42%] lg:w-[calc((100%_-_4rem)/3)]" />)}
            </div>
          ) : featured.length === 0 ? (
            <div className="text-center py-16 text-slate/80">
              <p className="font-display text-2xl mb-2">No featured artworks yet</p>
              <p className="text-sm">Check back soon for new additions</p>
            </div>
          ) : (
            <div
              ref={featuredCarouselRef}
              className="featured-artworks-carousel flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-4 md:gap-4"
              aria-label="Featured artwork carousel"
            >
              {featured.map((artwork, index) => (
                <div key={artwork._id} className="w-[74%] flex-none snap-start sm:w-[42%] lg:w-[calc((100%_-_4rem)/3)]">
                  <ArtworkCard
                    artwork={artwork}
                    variant="featured"
                    priority={index < 3}
                    onPreview={setFeaturedPreview}
                    onNavigate={saveHomePosition}
                    navigationState={{ from: "home", returnTo: "/", returnState: { restoreScroll: true } }}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 text-center md:mt-12">
            <Link to="/gallery" className="btn-secondary">
              View All Works
            </Link>
          </div>
        </div>
      </section>

      <section id="latest-works" className="bg-white py-12 md:py-16" aria-label="Latest Artworks">
        <div className="mx-auto max-w-[1920px] px-4 sm:px-6 lg:px-6">
          <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="eyebrow mb-2">Recent Additions</p>
              <h2 className="font-display text-3xl font-light text-charcoal md:text-4xl">
                Latest Works
              </h2>
            </div>
            <Link
              to="/gallery"
              className="self-start border-b border-gold pb-1 text-sm text-charcoal transition-colors hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              Browse Gallery →
            </Link>
          </div>

          <ArtworkMasonry
            artworks={latestArtworks}
            loading={latestLoading}
            skeletonCount={9}
            priorityCount={3}
            onNavigate={saveHomePosition}
            navigationState={{ from: "home", returnTo: "/", returnState: { restoreScroll: true } }}
            emptyState={
              <div className="py-16 text-center text-slate/80">
                <p className="mb-2 font-display text-2xl">No artworks uploaded yet</p>
                <p className="text-sm">New works will appear here after the admin adds them.</p>
              </div>
            }
          />
          <div className="mt-8 text-center md:mt-12">
            <Link to="/gallery" className="btn-secondary">
              View All Artworks
            </Link>
          </div>
        </div>
      </section>

      {/* ── About Preview ─────────────────────────────────────── */}
      {profile?.name && (
        <section className="section bg-white" aria-label="About the Artist">
          <div className="container-site">
            <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-2 lg:gap-20">
              {/* Photo */}
              <div className="relative">
                {profile.profilePhoto ? (
                  <img
                    src={profile.profilePhoto}
                    alt={profile.name}
                    className="mx-auto aspect-square w-full max-w-xs object-cover grayscale transition-all duration-700 hover:grayscale-0 sm:max-w-md"
                  />
                ) : (
                  <div className="mx-auto flex aspect-square w-full max-w-xs items-center justify-center bg-gray-100 sm:max-w-md">
                    <span className="text-gray-300 text-8xl">🎨</span>
                  </div>
                )}
                {/* Gold accent line */}
                <div className="absolute -bottom-4 -right-4 w-2/3 h-2/3 border border-gold/30 -z-10" />
              </div>

              {/* Text */}
              <div>
                <p className="eyebrow mb-4">The Artist</p>
                <h2 className="mb-5 font-display text-3xl font-light text-charcoal md:text-5xl">
                  {profile.name}
                </h2>
                <p className="mb-7 text-base font-light leading-relaxed text-slate md:text-lg">
                  {profile.about
                    ? profile.about.substring(0, 300) + (profile.about.length > 300 ? "…" : "")
                    : ""}
                </p>
                <Link to="/about" className="btn-primary">
                  Read More
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── Contact CTA ───────────────────────────────────────── */}
      <section className="bg-charcoal py-14 md:py-20" aria-label="Contact CTA">
        <div className="container-site text-center">
          <p className="eyebrow mb-4 text-white/80">Interested in a Piece?</p>
          <h2 className="mb-5 font-display text-3xl font-light text-white md:text-5xl">
            Let's Start a Conversation
          </h2>
          <p className="mx-auto mb-8 max-w-md text-base font-light leading-relaxed text-white/50 md:mb-10 md:text-lg">
            Every artwork is available for enquiry. Reach out to discuss availability,
            pricing, and commissions.
          </p>
          <Link to="/contact" className="btn-gold">
            Send an Enquiry
          </Link>
        </div>
      </section>
      {featuredPreview && (
        <ArtworkPreviewModal
          artwork={featuredPreview}
          onClose={() => setFeaturedPreview(null)}
        />
      )}
    </PublicLayout>
  );
};

export default HomePage;
