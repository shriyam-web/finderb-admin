"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../utils/supabase/client";
import { siteWaitText } from "../lib/siteReflection";

type CommentRow = {
  id: string;
  blog_id: string;
  author_name: string;
  content: string;
  created_at: string;
  parent_id: string | null;
  is_staff: boolean;
};

type BlogRef = { id: string; title: string };

export function BlogCommentsSection({
  blogs,
  canManage,
}: {
  blogs: BlogRef[];
  canManage: boolean;
}) {
  const [rows, setRows] = useState<CommentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const titles = useMemo(() => {
    const map = new Map<string, string>();
    for (const blog of blogs) map.set(blog.id, blog.title || "Untitled");
    return map;
  }, [blogs]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { data, error: loadError } = await supabase
      .from("blog_comments")
      .select("id, blog_id, author_name, content, created_at, parent_id, is_staff")
      .order("created_at", { ascending: false })
      .limit(300);
    setLoading(false);
    if (loadError) {
      setError(
        /parent_id|is_staff/i.test(loadError.message)
          ? "Comment replies need the database update. Run supabase/blog_comment_replies.sql, then refresh."
          : loadError.message,
      );
      setRows([]);
      return;
    }
    setRows((data || []) as CommentRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const repliesByParent = useMemo(() => {
    const map = new Map<string, CommentRow[]>();
    for (const row of rows) {
      if (!row.parent_id) continue;
      const list = map.get(row.parent_id) ?? [];
      list.push(row);
      map.set(row.parent_id, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    }
    return map;
  }, [rows]);

  const parents = rows.filter((row) => !row.parent_id);

  const sendReply = async (parent: CommentRow) => {
    const content = (drafts[parent.id] || "").trim();
    if (!canManage || content.length < 2 || savingId) return;
    setSavingId(parent.id);
    setError("");
    const supabase = createClient();
    const { error: insertError } = await supabase.from("blog_comments").insert({
      blog_id: parent.blog_id,
      user_key: "finderb-admin",
      author_name: "FinderB",
      content,
      parent_id: parent.id,
      is_staff: true,
      rating: null,
    });
    setSavingId(null);
    if (insertError) {
      setError(
        /parent_id|is_staff/i.test(insertError.message)
          ? "Comment replies need the database update. Run supabase/blog_comment_replies.sql, then try again."
          : insertError.message,
      );
      return;
    }
    setDrafts((prev) => ({ ...prev, [parent.id]: "" }));
    setNotice(`Reply sent. ${siteWaitText("now")}`);
    await load();
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="admin-page-title">Blog comments</h1>
        <p className="admin-page-subtitle">
          Reply to a reader. The reply shows under their comment on the article.
        </p>
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      {notice && !error ? <p className="text-sm text-teal-800">{notice}</p> : null}
      {loading ? <p className="text-sm text-slate-500">Loading comments…</p> : null}
      {!loading && parents.length === 0 ? (
        <p className="text-sm text-slate-500">No comments on blog articles yet.</p>
      ) : null}
      <div className="space-y-3">
        {parents.map((comment) => {
          const replies = repliesByParent.get(comment.id) ?? [];
          return (
            <article key={comment.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                {titles.get(comment.blog_id) || "Article"}
              </p>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">{comment.author_name || "Reader"}</p>
                <p className="text-[11px] text-slate-400">
                  {new Date(comment.created_at).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </p>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{comment.content}</p>
              {replies.length > 0 ? (
                <ul className="mt-3 space-y-2 border-l-2 border-teal-200 pl-3">
                  {replies.map((reply) => (
                    <li key={reply.id}>
                      <p className="text-xs font-semibold text-teal-800">
                        {reply.is_staff ? "FinderB" : reply.author_name || "Reader"}
                      </p>
                      <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{reply.content}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
              {canManage ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <textarea
                    value={drafts[comment.id] || ""}
                    onChange={(event) =>
                      setDrafts((prev) => ({ ...prev, [comment.id]: event.target.value }))
                    }
                    rows={2}
                    placeholder="Write a reply"
                    className="min-h-[64px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    disabled={savingId === comment.id || (drafts[comment.id] || "").trim().length < 2}
                    onClick={() => void sendReply(comment)}
                    className="h-10 shrink-0 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {savingId === comment.id ? "Sending…" : "Reply"}
                  </button>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-500">You can read comments. Replying needs edit access.</p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
