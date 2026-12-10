-- Task categories are one level now: each folder's lists take the folder's place, in their order, and the folders go.
WITH flat AS (
	SELECT l.id, row_number() OVER (
		PARTITION BY l.user_id
		ORDER BY coalesce(f.sort_order, l.sort_order), (f.id IS NOT NULL), l.sort_order, l.created_at
	) AS n
	FROM task_lists l
	LEFT JOIN task_lists f ON f.id = l.folder_id AND f.kind = 'folder'
	WHERE l.kind = 'list'
)
UPDATE task_lists SET sort_order = flat.n * 1024, folder_id = NULL FROM flat WHERE task_lists.id = flat.id;--> statement-breakpoint
DELETE FROM task_lists WHERE kind = 'folder';
