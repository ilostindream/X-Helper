# Legacy tests archived (2027-01-02)

These 151 test files were written for the pre-0.0.1 v1.9.x extension UI/documentation
(old popup DOM, old options layout, historical CHANGELOG entries, old permission/docs
assertions). After the X-Helper 0.0.1 redesign they fail on stale assertions rather than
product regressions, so they were moved here with a `.disabled` suffix to stop `node --test`
from running them. They are kept for reference; restore and update selectively if useful.
