"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowUpDown, Building2 } from "lucide-react";
import type { MyCommunityItem } from "@cirkkl/contracts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SearchBar from "@/components/events/SearchBar";
import Pagination from "@/components/events/Pagination";
import { LoadingAnimation } from "@/components/ui/LoadingAnimation";
import CommunityCard from "@/components/community/CommunityCard";
import { api } from "@/lib/api";

const COMMUNITIES_PER_PAGE = 12;

type SortOption = "recent" | "alphabetical";
type RelationFilter = "joined" | "managing";

const SORT_LABELS: Record<SortOption, string> = {
  recent: "Last activity",
  alphabetical: "Name (A–Z)",
};

export default function ProfileCommunitiesSection() {
  const [search, setSearch] = useState("");
  const [relationFilter, setRelationFilter] = useState<RelationFilter>("joined");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [page, setPage] = useState(1);
  const [communities, setCommunities] = useState<MyCommunityItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchCommunities = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.communities.mine({
        relation: relationFilter,
        search: search.trim() || undefined,
        sort: sortBy,
        page,
        limit: COMMUNITIES_PER_PAGE,
      });
      setCommunities(res.items || []);
      setTotalPages(res.meta?.totalPages ?? 0);
    } catch {
      setCommunities([]);
      setTotalPages(0);
    } finally {
      setLoading(false);
    }
  }, [relationFilter, search, sortBy, page]);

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

  const handleRelationFilter = (v: string) => {
    setRelationFilter(v as RelationFilter);
    setPage(1);
  };

  const handleSort = (v: SortOption) => {
    setSortBy(v);
    setPage(1);
  };

  const emptyTitle = search
    ? `No communities matching "${search}"`
    : relationFilter === "managing"
      ? "Not managing any communities yet"
      : "Not in any communities yet";

  const emptySubtitle =
    relationFilter === "managing"
      ? "Communities you lead or manage will appear here."
      : "Communities you join will appear here.";

  return (
    <div className="w-full flex-1 min-h-[70vh] lg:min-h-0 flex flex-col bg-white rounded-t-[20px] rounded-b-none border border-b-0 border-[#E5E5EA] overflow-hidden">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 pt-6 pb-4">
        <Tabs value={relationFilter} onValueChange={handleRelationFilter} className="w-full sm:w-auto">
          <TabsList className="inline-flex w-full sm:w-auto bg-[#F5F5F7] p-1 rounded-xl">
            <TabsTrigger
              value="joined"
              className="flex-1 sm:flex-initial px-4 rounded-lg data-active:bg-white data-active:text-[#111111] data-active:shadow-sm"
            >
              Joined
            </TabsTrigger>
            <TabsTrigger
              value="managing"
              className="flex-1 sm:flex-initial px-4 rounded-lg data-active:bg-white data-active:text-[#111111] data-active:shadow-sm"
            >
              Managing
            </TabsTrigger>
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

          <div className="relative self-end sm:self-auto">
            <button
              type="button"
              onClick={() => {
                const menu = document.getElementById("profile-community-sort-menu");
                if (menu) menu.classList.toggle("hidden");
              }}
              onBlur={(e) => {
                if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                  document.getElementById("profile-community-sort-menu")?.classList.add("hidden");
                }
              }}
              className="flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] border-[#E5E5EA] bg-white text-[#111111] hover:bg-[#F5F5F7] transition-colors focus:outline-none shrink-0"
              aria-label="Sort communities"
              title="Sort communities"
            >
              <ArrowUpDown size={17} className="text-[#111111]" />
            </button>
            <div
              id="profile-community-sort-menu"
              className="hidden absolute top-full right-0 mt-2 w-44 z-50 overflow-hidden rounded-xl border border-[#E5E5EA] bg-white shadow-md"
            >
              <div className="p-1">
                {(Object.keys(SORT_LABELS) as SortOption[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      handleSort(option);
                      document.getElementById("profile-community-sort-menu")?.classList.add("hidden");
                    }}
                    className={`w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#F5F5F7] transition-colors ${
                      sortBy === option ? "font-semibold bg-[#F5F5F7]" : ""
                    }`}
                  >
                    {SORT_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 flex flex-col">
        {loading ? (
          <div className="flex-1 flex justify-center items-center py-20">
            <LoadingAnimation width={260} height={260} />
          </div>
        ) : communities.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] flex items-center justify-center mb-4">
              <Building2 size={20} className="text-[#6E6E73]" strokeWidth={1.5} />
            </div>
            <h2 className="text-[15px] font-bold text-[#111111] mb-1">{emptyTitle}</h2>
            <p className="text-[13px] text-[#6E6E73] max-w-sm mb-4">{emptySubtitle}</p>
            {!search && (
              <Link
                href="/community"
                className="px-4 py-2 rounded-xl border border-[#E5E5EA] bg-white text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Explore Communities
              </Link>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {communities.map((community) => (
                <CommunityCard
                  key={community.id}
                  community={community}
                  href={relationFilter === "managing" ? `/dashboard?orgId=${community.id}` : undefined}
                  openInNewTab={relationFilter === "managing"}
                />
              ))}
            </div>
            {totalPages > 1 && (
              <Pagination current={page} total={totalPages} onChange={setPage} />
            )}
          </>
        )}
      </div>
    </div>
  );
}
