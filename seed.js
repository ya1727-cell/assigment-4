require("dotenv").config();
const db=require("./db");

async function seed(){
  const c=await db.getConnection();
  try{
    await c.beginTransaction();
    const [ss]=await c.execute("SELECT SupplierID FROM Suppliers WHERE SupplierName='FreshFoods' LIMIT 1");
    let supplierID=ss.length?ss[0].SupplierID:null;
    if(!supplierID){
      const [r]=await c.execute("INSERT INTO Suppliers(SupplierName,ContactNumber) VALUES(?,?)",["FreshFoods","01001234567"]);
      supplierID=r.insertId;
    }
    const wanted=[["Milk",15,50],["Bread",10,30],["Eggs",20,40]];
    const ids={};
    for(const [name,price,stock] of wanted){
      const [found]=await c.execute("SELECT ProductID FROM Products WHERE ProductName=? AND SupplierID=? LIMIT 1",[name,supplierID]);
      if(found.length) ids[name]=found[0].ProductID;
      else{
        const [r]=await c.execute("INSERT INTO Products(ProductName,Price,StockQuantity,SupplierID) VALUES(?,?,?,?)",[name,price,stock,supplierID]);
        ids[name]=r.insertId;
      }
    }
    const [sales]=await c.execute("SELECT SaleID FROM Sales WHERE ProductID=? AND QuantitySold=2 AND SaleDate='2025-05-20' LIMIT 1",[ids.Milk]);
    if(!sales.length){
      await c.execute("INSERT INTO Sales(ProductID,QuantitySold,SaleDate) VALUES(?,?,?)",[ids.Milk,2,"2025-05-20"]);
      await c.execute("UPDATE Products SET StockQuantity=StockQuantity-2 WHERE ProductID=?",[ids.Milk]);
    }
    await c.commit();
    console.log("Seed data inserted successfully.");
  }catch(e){await c.rollback();throw e;}
  finally{c.release();await db.end();}
}
seed().catch(e=>{console.error(e);process.exit(1);});
