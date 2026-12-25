"use client";
import { useState, useEffect, useCallback } from "react";
import { useGame } from "@/components/GameProvider";
import { completeTask, getCompletedTasksToday } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase";

/** Today's task state and the action that completes one. */
export function useDailyTasks() {
  const { player, refreshPlayer } = useGame();
  const [completedTasks, setCompletedTasks] = useState<string[]>([]);
  const [completing, setCompleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCompleted = useCallback(async () => {
    if (!player) return;
    try {
      const completed = await getCompletedTasksToday(player.id);
      setCompletedTasks(completed);
    } catch {
      // ignore load errors
    }
  }, [player]);

  useEffect(() => {
    loadCompleted();
  }, [loadCompleted]);

  const handleComplete = async (taskName: string) => {
    if (!player || completedTasks.includes(taskName)) return;
    setCompleting(taskName);
    setError(null);
    try {
      if (isSupabaseConfigured) {
        // The server grants the points, once per task per UTC day.
        const res = await fetch("/api/tasks/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ walletAddress: player.walletAddress, taskName }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok && data.error !== "already_done") throw new Error("Failed to complete task");
      } else {
        await completeTask(player.id, taskName);
      }
      setCompletedTasks((prev) => [...prev, taskName]);
      await refreshPlayer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete task");
    } finally {
      setCompleting(null);
    }
  };

  return { player, completedTasks, completing, error, handleComplete };
}
