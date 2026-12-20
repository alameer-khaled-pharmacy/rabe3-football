select count(*) filter (where done) as done, count(*) filter (where not done) as pending,
       count(*) filter (where not done and attempts >= 3) as stuck,
       max(updated_at) as last_touch
from history_queue;
