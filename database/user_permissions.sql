
-- Question 14: Create a user and grant permissions

CREATE USER IF NOT EXISTS 'store_manager'@'localhost'
IDENTIFIED BY 'youmna1234';

GRANT SELECT, INSERT, UPDATE
ON retail_store.*
TO 'store_manager'@'localhost';


-- Question 15: Revoke UPDATE permission

REVOKE UPDATE
ON retail_store.*
FROM 'store_manager'@'localhost';


-- Question 16: Grant DELETE permission only on Sales table

GRANT DELETE
ON retail_store.Sales
TO 'store_manager'@'localhost';


-- Verify permissions

SHOW GRANTS FOR 'store_manager'@'localhost';
