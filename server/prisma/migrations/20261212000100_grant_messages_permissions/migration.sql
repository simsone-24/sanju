-- Data only. The Messages module is new, so no group holds any of its permissions yet; the Super
-- Admin group of every company gets all three so the feature is usable straight away. Other groups
-- are granted from Masters -> User Groups.
INSERT IGNORE INTO `user_group_permissions` (`user_group_id`, `module`, `action`)
SELECT g.`id`, 'MESSAGES', a.`action`
FROM `user_groups` g
CROSS JOIN (
  SELECT 'canView' AS `action`
  UNION ALL SELECT 'canSend'
  UNION ALL SELECT 'canEdit'
) a
WHERE g.`group_name` = 'Super Admin' AND g.`deleted_at` IS NULL;
