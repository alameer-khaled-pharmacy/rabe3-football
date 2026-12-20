select done, count(*) as rows, max(updated_at) as last_touch, count(*) filter (where attempts >= 3 and not done) as stuck from history_queue group by 1;
