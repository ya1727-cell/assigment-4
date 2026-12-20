require("dotenv").config();
const express = require("express");
const db = require("./db");
const app = express();
app.use(express.json());

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
app.get("/", (req, res) => res.json({message:"Retail Store API is running"}));

/* PRODUCTS CRUD */
app.post("/api/products", asyncRoute(async (req,res) => {
  const {ProductName,Price,StockQuantity,SupplierID} = req.body;
  if (Price === undefined || StockQuantity === undefined || !SupplierID)
    return res.status(400).json({message:"Price, StockQuantity and SupplierID are required"});
  const [r] = await db.execute(
    "INSERT INTO Products(ProductName,Price,StockQuantity,SupplierID) VALUES(?,?,?,?)",
    [ProductName ?? null,Price,StockQuantity,SupplierID]);
  res.status(201).json({message:"Product created",ProductID:r.insertId});
}));
app.get("/api/products", asyncRoute(async (req,res) => {
  const [rows] = await db.query("SELECT p.*,s.SupplierName FROM Products p JOIN Suppliers s ON p.SupplierID=s.SupplierID ORDER BY p.ProductID");
  res.json(rows);
}));
app.get("/api/products/:id", asyncRoute(async (req,res) => {
  const [rows] = await db.execute("SELECT * FROM Products WHERE ProductID=?",[req.params.id]);
  if (!rows.length) return res.status(404).json({message:"Product not found"});
  res.json(rows[0]);
}));
app.put("/api/products/:id", asyncRoute(async (req,res) => {
  const allowed = ["ProductName","Price","StockQuantity","SupplierID"];
  const fields = allowed.filter(k => req.body[k] !== undefined);
  if (!fields.length) return res.status(400).json({message:"Send at least one field"});
  const values = fields.map(k => req.body[k]);
  const [r] = await db.execute(`UPDATE Products SET ${fields.map(k=>k+"=?").join(",")} WHERE ProductID=?`,[...values,req.params.id]);
  if (!r.affectedRows) return res.status(404).json({message:"Product not found"});
  res.json({message:"Product updated"});
}));
app.patch("/api/products/by-name/Bread/price", asyncRoute(async (req,res) => {
  const [r] = await db.query("UPDATE Products SET Price=25.00 WHERE ProductName='Bread'");
  res.json({message:"Bread price set to 25.00",affectedRows:r.affectedRows});
}));
app.delete("/api/products/by-name/Eggs", asyncRoute(async (req,res) => {
  const [r] = await db.query("DELETE FROM Products WHERE ProductName='Eggs'");
  if (!r.affectedRows) return res.status(404).json({message:"Eggs not found"});
  res.json({message:"Eggs deleted"});
}));
app.delete("/api/products/:id", asyncRoute(async (req,res) => {
  const [r] = await db.execute("DELETE FROM Products WHERE ProductID=?",[req.params.id]);
  if (!r.affectedRows) return res.status(404).json({message:"Product not found"});
  res.json({message:"Product deleted"});
}));

/* SUPPLIERS CRUD */
app.post("/api/suppliers", asyncRoute(async (req,res) => {
  const {SupplierName,ContactNumber}=req.body;
  if (!SupplierName || !ContactNumber) return res.status(400).json({message:"SupplierName and ContactNumber required"});
  const [r]=await db.execute("INSERT INTO Suppliers(SupplierName,ContactNumber) VALUES(?,?)",[SupplierName,String(ContactNumber)]);
  res.status(201).json({message:"Supplier created",SupplierID:r.insertId});
}));
app.get("/api/suppliers", asyncRoute(async (req,res) => {
  const [rows]=await db.query("SELECT * FROM Suppliers ORDER BY SupplierID"); res.json(rows);
}));
app.put("/api/suppliers/:id", asyncRoute(async (req,res) => {
  const keys=["SupplierName","ContactNumber"].filter(k=>req.body[k]!==undefined);
  if (!keys.length) return res.status(400).json({message:"Send SupplierName or ContactNumber"});
  const vals=keys.map(k=>k==="ContactNumber"?String(req.body[k]):req.body[k]);
  const [r]=await db.execute(`UPDATE Suppliers SET ${keys.map(k=>k+"=?").join(",")} WHERE SupplierID=?`,[...vals,req.params.id]);
  if (!r.affectedRows) return res.status(404).json({message:"Supplier not found"});
  res.json({message:"Supplier updated"});
}));
app.delete("/api/suppliers/:id", asyncRoute(async (req,res) => {
  const [r]=await db.execute("DELETE FROM Suppliers WHERE SupplierID=?",[req.params.id]);
  if (!r.affectedRows) return res.status(404).json({message:"Supplier not found"});
  res.json({message:"Supplier deleted"});
}));

/* SALES */
app.post("/api/sales", asyncRoute(async (req,res) => {
  const {ProductID,QuantitySold,SaleDate}=req.body;
  if (!ProductID || !Number.isInteger(Number(QuantitySold)) || Number(QuantitySold)<=0 || !SaleDate)
    return res.status(400).json({message:"ProductID, positive QuantitySold and SaleDate required"});
  const c=await db.getConnection();
  try {
    await c.beginTransaction();
    const [p]=await c.execute("SELECT StockQuantity FROM Products WHERE ProductID=? FOR UPDATE",[ProductID]);
    if (!p.length) {await c.rollback();return res.status(404).json({message:"Product not found"});}
    if (p[0].StockQuantity<Number(QuantitySold)) {await c.rollback();return res.status(400).json({message:"Not enough stock"});}
    const [r]=await c.execute("INSERT INTO Sales(ProductID,QuantitySold,SaleDate) VALUES(?,?,?)",[ProductID,Number(QuantitySold),SaleDate]);
    await c.execute("UPDATE Products SET StockQuantity=StockQuantity-? WHERE ProductID=?",[Number(QuantitySold),ProductID]);
    await c.commit(); res.status(201).json({message:"Sale recorded",SaleID:r.insertId});
  } catch(e) {await c.rollback();throw e;} finally {c.release();}
}));
app.get("/api/sales", asyncRoute(async (req,res) => {
  const [rows]=await db.query("SELECT s.*,p.ProductName FROM Sales s JOIN Products p ON p.ProductID=s.ProductID ORDER BY s.SaleID"); res.json(rows);
}));
app.get("/api/sales/product/:id", asyncRoute(async (req,res) => {
  const [rows]=await db.execute("SELECT s.*,p.ProductName FROM Sales s JOIN Products p ON p.ProductID=s.ProductID WHERE s.ProductID=?",[req.params.id]); res.json(rows);
}));

/* DATABASE MODIFICATION ENDPOINTS */
app.post("/api/database-changes/products/category", asyncRoute(async (req,res) => {
  await db.query("ALTER TABLE Products ADD COLUMN Category VARCHAR(100) NULL");
  res.json({message:"Category added"});
}));
app.delete("/api/database-changes/products/category", asyncRoute(async (req,res) => {
  await db.query("ALTER TABLE Products DROP COLUMN Category");
  res.json({message:"Category removed"});
}));
app.patch("/api/database-changes/suppliers/contact-number-length", asyncRoute(async (req,res) => {
  await db.query("ALTER TABLE Suppliers MODIFY ContactNumber VARCHAR(15) NOT NULL");
  res.json({message:"ContactNumber changed to VARCHAR(15)"});
}));
app.patch("/api/database-changes/products/product-name-not-null", asyncRoute(async (req,res) => {
  const [nulls]=await db.query("SELECT ProductID FROM Products WHERE ProductName IS NULL");
  if (nulls.length) return res.status(400).json({message:"ProductName contains NULL values",rows:nulls});
  await db.query("ALTER TABLE Products MODIFY ProductName VARCHAR(255) NOT NULL");
  res.json({message:"ProductName is now NOT NULL"});
}));

/* REPORTING ENDPOINTS */
app.get("/api/reports/total-sold", asyncRoute(async (req,res) => {
  const [rows]=await db.query(`SELECT p.ProductID,p.ProductName,COALESCE(SUM(s.QuantitySold),0) AS TotalQuantitySold
    FROM Products p LEFT JOIN Sales s ON p.ProductID=s.ProductID GROUP BY p.ProductID,p.ProductName`);
  res.json(rows);
}));
app.get("/api/reports/highest-stock", asyncRoute(async (req,res) => {
  const [rows]=await db.query("SELECT ProductID,ProductName,StockQuantity FROM Products ORDER BY StockQuantity DESC LIMIT 1");
  res.json(rows[0] || null);
}));
app.get("/api/reports/suppliers-starting-f", asyncRoute(async (req,res) => {
  const [rows]=await db.query("SELECT * FROM Suppliers WHERE SupplierName LIKE 'F%'"); res.json(rows);
}));
app.get("/api/reports/never-sold", asyncRoute(async (req,res) => {
  const [rows]=await db.query(`SELECT p.* FROM Products p LEFT JOIN Sales s ON p.ProductID=s.ProductID WHERE s.SaleID IS NULL`); res.json(rows);
}));
app.get("/api/reports/sales-details", asyncRoute(async (req,res) => {
  const [rows]=await db.query(`SELECT p.ProductName,s.QuantitySold,s.SaleDate FROM Sales s
    JOIN Products p ON p.ProductID=s.ProductID ORDER BY s.SaleDate`); res.json(rows);
}));

app.use((req,res)=>res.status(404).json({message:"Route not found"}));
app.use((err,req,res,next)=>{
  console.error(err);
  if (err.code==="ER_NO_REFERENCED_ROW_2") return res.status(400).json({message:"Invalid foreign key"});
  if (err.code==="ER_ROW_IS_REFERENCED_2") return res.status(409).json({message:"Record is used by another table and cannot be deleted"});
  if (err.code==="ER_DUP_FIELDNAME" || err.code==="ER_BAD_FIELD_ERROR") return res.status(400).json({message:"Column change already applied or column does not exist"});
  res.status(500).json({message:"Server error",error:err.message});
});

const PORT=Number(process.env.PORT||3000);
(async()=>{
  try {
    await db.query("SELECT 1");
    console.log("Connected to MySQL");
    app.listen(PORT,()=>console.log(`Server running at http://localhost:${PORT}`));
  } catch(e) { console.error("MySQL connection failed:",e.message); process.exit(1); }
})();
