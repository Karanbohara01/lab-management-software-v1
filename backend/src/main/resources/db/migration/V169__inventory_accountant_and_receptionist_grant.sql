-- Grant Inventory access (read + write) to Accountant and Receptionist roles
-- so finance and front-desk staff can view stock, suppliers, purchase orders, and record stock movements.
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name IN ('ACCOUNTANT', 'RECEPTIONIST')
  AND p.name IN ('INVENTORY_READ', 'INVENTORY_WRITE');
