const {initializeApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const app=initializeApp();
const db=getFirestore(app,'ai-studio-b69e564f-6be9-4fb1-b574-7eda16179c50');
const fail=(message,code='invalid-argument')=>{throw new HttpsError(code,message)};
const actor=r=>{if(!r.auth?.token.email_verified) fail('Verified login required','unauthenticated');return r.auth.uid};
const id=v=>{if(typeof v!=='string'||! /^[a-zA-Z0-9_-]{1,128}$/.test(v)) fail('Invalid ID');return v};
const str=(v,min,max)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max) fail('Invalid text field');return v.trim()};
const money=v=>Math.round(v*100)/100;
exports.checkout=onCall(async r=>{
 const uid=actor(r), {items,shipping,requestId}=r.data||{}; id(requestId);
 if(!Array.isArray(items)||!items.length||items.length>100||shipping?.paymentMethod!=='cod') fail('Invalid cart or payment method');
 const seen=new Set(); for(const i of items){id(i.productId);if(seen.has(i.productId)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>99)fail('Invalid quantity or duplicate product');seen.add(i.productId)}
 const address={buyerName:str(shipping.buyerName,2,80),buyerPhone:str(shipping.buyerPhone,6,30),shippingAddress:str(shipping.shippingAddress,5,240),shippingCity:str(shipping.shippingCity,2,80),postalCode:str(shipping.postalCode,2,20)};
 return db.runTransaction(async t=>{
 const receipt=db.doc(`users/${uid}/checkoutRequests/${requestId}`), prior=await t.get(receipt);if(prior.exists())return prior.data().orders;
 const cfg=(await t.get(db.doc('settings/marketplace'))).data()||{commissionRate:8,freeShippingThreshold:120,flatShippingFee:9.5};
 const groups=new Map(), updates=[];
 for(const i of items){const ref=db.doc(`products/${i.productId}`), p=(await t.get(ref)).data();if(!p||p.status!=='active'||!Number.isFinite(p.price)||p.price<=0||!Number.isInteger(p.stock)||p.stock<i.quantity)fail('Product unavailable or insufficient stock','failed-precondition');const sid=id(p.sellerId);if(!groups.has(sid)){const s=(await t.get(db.doc(`sellers/${sid}`))).data();if(!s||s.status!=='approved'||s.ownerId!==p.sellerOwnerId)fail('Seller unavailable','failed-precondition');groups.set(sid,{s,items:[]})}groups.get(sid).items.push({productId:i.productId,title:p.title,price:p.price,quantity:i.quantity,imageUrl:p.imageUrl||''});updates.push([ref,p.stock-i.quantity,i.productId]);}
 const orders=[];for(const [sellerId,g] of groups){if(g.items.length>20)fail('Maximum 20 distinct items per seller');const subtotal=money(g.items.reduce((a,i)=>a+i.price*i.quantity,0)), shippingFee=subtotal>=cfg.freeShippingThreshold?0:cfg.flatShippingFee, ref=db.collection('orders').doc();const order={id:ref.id,buyerId:uid,...address,sellerId,sellerOwnerId:g.s.ownerId,sellerName:g.s.storeName,items:g.items,subtotal,shippingFee,commissionRate:cfg.commissionRate,commissionAmount:money(subtotal*cfg.commissionRate/100),total:money(subtotal+shippingFee),paymentMethod:'cod',status:'placed',trackingNote:'Order placed with Cash on Delivery — awaiting seller confirmation.'};t.create(ref,{...order,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});orders.push(order)}
 for(const [ref,stock,pid] of updates){t.update(ref,{stock,updatedAt:FieldValue.serverTimestamp()});t.delete(db.doc(`users/${uid}/cart/${pid}`))}t.create(receipt,{orders,createdAt:FieldValue.serverTimestamp()});return orders;
 });
});
const transitions={placed:['confirmed','packed','shipped','cancelled'],confirmed:['packed','shipped','delivered','cancelled'],packed:['shipped','delivered','cancelled'],shipped:['delivered'],delivered:[],cancelled:[]};
exports.fulfillOrder=onCall(async r=>{const uid=actor(r),{orderId,status,trackingNote}=r.data||{};id(orderId);const note=str(trackingNote,0,200);await db.runTransaction(async t=>{const ref=db.doc(`orders/${orderId}`),o=(await t.get(ref)).data();if(!o)fail('Order not found','not-found');const admin=(await t.get(db.doc(`admins/${uid}`))).exists;const staff=admin||o.sellerOwnerId===uid;if(!staff&&!(o.buyerId===uid&&o.status==='placed'&&status==='cancelled'))fail('Not authorized','permission-denied');if(status===o.status)return;if(!transitions[o.status]?.includes(status))fail('Invalid status transition');const restock=[];if(status==='cancelled'){for(const i of o.items){const p=db.doc(`products/${id(i.productId)}`);if(!(await t.get(p)).exists)fail('Restore missing product before cancellation','failed-precondition');restock.push([p,i.quantity])}}for(const [p,q] of restock)t.update(p,{stock:FieldValue.increment(q),updatedAt:FieldValue.serverTimestamp()});t.update(ref,{status,trackingNote:note,updatedAt:FieldValue.serverTimestamp()});});return {ok:true}});
