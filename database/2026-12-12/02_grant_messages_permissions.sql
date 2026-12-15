-- Date: 2026-12-12
-- Purpose: Grants the new MESSAGES permissions (canView, canSend, canEdit) to every company's
--          Super Admin group. Data only: no table, column or index changes.
-- Module / feature: Messages (WhatsApp Cloud API), Permissions
-- Matches: server/prisma/migrations/20261212000100_grant_messages_permissions/migration.sql

INSERT IGNORE INTO `user_group_permissions` (`user_group_id`, `module`, `action`)
SELECT g.`id`, 'MESSAGES', a.`action`
FROM `user_groups` g
CROSS JOIN (
  SELECT 'canView' AS `action`
  UNION ALL SELECT 'canSend'
  UNION ALL SELECT 'canEdit'
) a
WHERE g.`group_name` = 'Super Admin' AND g.`deleted_at` IS NULL;

-- ROLLBACK:
-- DELETE FROM `user_group_permissions` WHERE `module` = 'MESSAGES';
-- DELETE FROM `user_permission_overrides` WHERE `module` = 'MESSAGES';
