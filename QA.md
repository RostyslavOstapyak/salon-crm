# Перевірка Salon CRM

Перевірка коду: node lint.cjs. Вона забороняє коментарі-відкладання (TODO, FIXME, «пізніше», «баг» тощо) і стежить, щоб кожен скрипт з app/ був підключений в index.html.
20.12.2026 • Chrome на Windows. Окремий тестовий профіль, синтетичні контакти.
31 браузерна перевірка через фактичний index.html. Відтворення з папки проєкту: node --expose-internals qa.cjs (Node 18) або node qa.cjs (Node із вбудованим WebSocket).

1. Actual index loads with 3 staff and calendar
2. Demo data consistent with business rules
3. Create new client and booking from calendar
4. Client and visible calendar card persisted
5. Double booking rejected
6. Break intersection rejected
7. Closing-hour intersection rejected
8. Shift end intersection rejected
9. Editing does not conflict with same booking
10. Reschedule updates existing booking
11. Cancelled visit frees slot and remains in history
12. Schedule edit is saved and reported as a conflict, nothing is moved automatically
13. Restoring the schedule clears the conflict
14. Date override saved separately from weekly schedule
15. Removing date override restores weekly schedule
16. Services can be assigned from the staff card
17. Phone search normalizes digits
18. Client card shows cancelled visit
19. Duplicate customer phone rejected
20. Catalogue duration changes do not alter existing booking
21. Utilization excludes break/cancelled minutes and rounds correctly
22. Saved state is valid after all operations
23. Reload retains saved working state
24. 390px mobile shows the same time grid as desktop, with the current-time line, without page overflow
25. JSON export contains the locally saved client
26. Confirmed reset starts with clean data
27. First-run steps lead a new owner to the first booking
28. Old section address opens the new section
29. Economy: expense is saved, totals update, a master row expands to details
30. Calendar: week view, team schedule; a schedule cell opens that day for editing
31. File-picker restore recovers clients and booking history
PASS 31

Перевірено браузерну поведінку, а не багатокористувацьке розгортання.