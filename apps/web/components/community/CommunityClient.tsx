"use client";

import { useState, useEffect, useCallback } from "react";
import { ArrowUpDown, Building2 } from "lucide-react";
import type { PublicCommunityItem } from "@cirkkl/contracts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SearchBar from "@/components/events/SearchBar";
import Pagination from "@/components/events/Pagination";
import { LoadingAnimation } from "@/components/ui/LoadingAnimation";
import CommunityCard from "@/components/community/CommunityCard";
import { api } from "@/lib/api";

const COMMUNITIES_PER_PAGE = 12;

const COMMUNITY_CATEGORIES = [
  "Tech",
  "Community",
  "Cultural",
  "Educational",
  "Entrepreneurship",
  "Sports",
  "Arts & Media",
  "Social Impact",
  "General",
];

type SortOption = "popular" | "recent" | "alphabetical";
type VerifiedFilter = "all" | "verified" | "independent" | "joined" | "managing";

export default function CommunityClient() {
  const [search, setSearch] = useState("");
  const [verifiedFilter, setVerifiedFilter] = useState<VerifiedFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sortBy, setSortBy] = useState<SortOption>("popular");
  const [page, setPage] = useState(1);
  const [communities, setCommunities] = useState<PublicCommunityItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchCommunities = useCallback(async () => {
    setLoading(true);
    try {
      if (verifiedFilter === "managing") {
        const res = await api.communities.mine({
          relation: "managing",
          search: search.trim() || undefined,
          category: categoryFilter === "All" ? undefined : categoryFilter,
          sort: sortBy,
          page,
          limit: COMMUNITIES_PER_PAGE,
        });
        setCommunities(res.items || []);
        setTotalPages(res.meta?.totalPages ?? 0);
      } else {
        const res = await api.communities.list({
          search: search.trim() || undefined,
          category: categoryFilter === "All" ? undefined : categoryFilter,
          verifiedFilter,
          sort: sortBy,
          page,
          limit: COMMUNITIES_PER_PAGE,
        });
        setCommunities(res.items || []);
        setTotalPages(res.meta?.totalPages ?? 0);
      }
    } catch {
      setCommunities([]);
      setTotalPages(0);
    } finally {
      setLoading(false);
    }
  }, [search, verifiedFilter, categoryFilter, sortBy, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCommunities();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchCommunities]);

  const handleSearch = (v: string) => {
    setSearch(v);
    setPage(1);
  };

  const handleCategoryFilter = (v: string) => {
    setCategoryFilter(v);
    setPage(1);
  };

  const handleVerifiedFilter = (v: string) => {
    setVerifiedFilter(v as VerifiedFilter);
    setPage(1);
  };

  const handleSort = (v: SortOption) => {
    setSortBy(v);
    setPage(1);
  };

  return (
    <main className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto px-6 pt-32 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <Tabs value={verifiedFilter} onValueChange={handleVerifiedFilter} className="w-full sm:w-auto">
            <TabsList className="inline-flex w-full sm:w-auto">
              <TabsTrigger value="all" className="flex-1 sm:flex-initial px-4">All</TabsTrigger>
              <TabsTrigger value="verified" className="flex-1 sm:flex-initial px-4">Verified</TabsTrigger>
              <TabsTrigger value="independent" className="flex-1 sm:flex-initial px-5">Independent</TabsTrigger>
              <TabsTrigger value="joined" className="flex-1 sm:flex-initial px-4">Joined</TabsTrigger>
              <TabsTrigger value="managing" className="flex-1 sm:flex-initial px-4">Managing</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <div className="w-full sm:w-[240px]">
              <SearchBar
                value={search}
                onChange={handleSearch}
                placeholder="Search communities..."
              />
            </div>

            <div className="relative w-full sm:w-[180px]">
              <button
                type="button"
                onClick={() => {
                  const menu = document.getElementById("community-category-menu");
                  if (menu) menu.classList.toggle("hidden");
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                    document.getElementById("community-category-menu")?.classList.add("hidden");
                  }
                }}
                className="flex h-12 w-full items-center justify-between rounded-xl border-[1.5px] border-[#E5E5EA] bg-white px-4 py-2 text-sm text-[#111111] focus:outline-none"
              >
                <span className="truncate">
                  {categoryFilter === "All" ? "All Types" : categoryFilter}
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4 opacity-50"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <div
                id="community-category-menu"
                className="hidden absolute top-full left-0 mt-2 w-full z-50 overflow-hidden rounded-xl border border-[#E5E5EA] bg-white shadow-md"
              >
                <div className="max-h-60 overflow-y-auto p-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[#E5E5EA] hover:[&::-webkit-scrollbar-thumb]:bg-[#D1D1D6]">
                  <button
                    type="button"
                    onClick={() => {
                      handleCategoryFilter("All");
                      document.getElementById("community-category-menu")?.classList.add("hidden");
                    }}
                    className={`w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#F5F5F7] transition-colors ${
                      categoryFilter === "All" ? "font-semibold bg-[#F5F5F7]" : ""
                    }`}
                  >
                    All Types
                  </button>
                  {COMMUNITY_CATEGORIES.map((cat) => (
                    <button
                      type="button"
                      key={cat}
                      onClick={() => {
                        handleCategoryFilter(cat);
                        document.getElementById("community-category-menu")?.classList.add("hidden");
                      }}
                      className={`w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#F5F5F7] transition-colors ${
                        categoryFilter === cat ? "font-semibold bg-[#F5F5F7]" : ""
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="relative self-end sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  const menu = document.getElementById("community-sort-menu");
                  if (menu) menu.classList.toggle("hidden");
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                    document.getElementById("community-sort-menu")?.classList.add("hidden");
                  }
                }}
                className="flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] border-[#E5E5EA] bg-white text-[#111111] hover:bg-[#F5F5F7] transition-colors focus:outline-none shrink-0"
                aria-label="Sort communities"
                title="Sort communities"
              >
                <ArrowUpDown size={17} className="text-[#111111]" />
              </button>
              <div
                id="community-sort-menu"
                className="hidden absolute top-full right-0 mt-2 w-44 z-50 overflow-hidden rounded-xl border border-[#E5E5EA] bg-white shadow-md"
              >
                <div className="p-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleSort("popular");
                      document.getElementById("community-sort-menu")?.classList.add("hidden");
                    }}
                    className={`w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#F5F5F7] transition-colors ${
                      sortBy === "popular" ? "font-semibold bg-[#F5F5F7]" : ""
                    }`}
                  >
                    Most members
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSort("recent");
                      document.getElementById("community-sort-menu")?.classList.add("hidden");
                    }}
                    className={`w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#F5F5F7] transition-colors ${
                      sortBy === "recent" ? "font-semibold bg-[#F5F5F7]" : ""
                    }`}
                  >
                    Recently added
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleSort("alphabetical");
                      document.getElementById("community-sort-menu")?.classList.add("hidden");
                    }}
                    className={`w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#F5F5F7] transition-colors ${
                      sortBy === "alphabetical" ? "font-semibold bg-[#F5F5F7]" : ""
                    }`}
                  >
                    A–Z
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-20">
            <LoadingAnimation width={300} height={300} />
          </div>
        ) : communities.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] flex items-center justify-center mb-4">
              <Building2 size={20} className="text-[#6E6E73]" strokeWidth={1.5} />
            </div>
            <h2 className="text-lg font-bold text-[#111111] mb-1">
              {search
                ? `No communities matching "${search}"`
                : verifiedFilter === "joined"
                  ? "No joined communities yet"
                  : verifiedFilter === "managing"
                    ? "Not managing any communities yet"
                    : "No communities found"}
            </h2>
            <p className="text-sm text-[#6E6E73] max-w-sm">
              {verifiedFilter === "joined" && !search
                ? "Communities you join will appear here."
                : verifiedFilter === "managing" && !search
                  ? "Communities you lead or manage will appear here."
                  : "Try adjusting your search or filter to discover other organisations."}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {communities.map((community) => (
                <CommunityCard
                  key={community.id}
                  community={community}
                  href={verifiedFilter === "managing" ? `/dashboard?orgId=${community.id}` : undefined}
                  openInNewTab={verifiedFilter === "managing"}
                />
              ))}
            </div>
            {totalPages > 1 && (
              <Pagination current={page} total={totalPages} onChange={setPage} />
            )}
          </>
        )}
      </div>
    </main>
  );
}
