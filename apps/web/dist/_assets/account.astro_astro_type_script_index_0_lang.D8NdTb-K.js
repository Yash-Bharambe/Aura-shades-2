import{f,s as h}from"./api.DcwIAAXq.js";import{h as v,i as x,c as w,b as $,f as m,t as E,j as u}from"./store.qAEn_DCq.js";import{l as b}from"./i18n.B3zmRutW.js";const I=new URLSearchParams(window.location.search);let a=I.get("tab")||"orders",n=null,i="",g=[];function s(){const o=document.getElementById("account-root");if(!o)return;const r=v(),d=x(),c=w(),p=$(),y=`
        <div class="tab-bar">
          <button type="button" class="tab-btn ${a==="orders"?"active":""}" data-tab="orders">Orders (${d.length})</button>
          <button type="button" class="tab-btn ${a==="wishlist"?"active":""}" data-tab="wishlist">Wishlist (${c.length})</button>
          <button type="button" class="tab-btn ${a==="profile"?"active":""}" data-tab="profile">Account</button>
        </div>
      `;let l="";if(a==="orders")l=d.length===0?'<div class="empty-state"><p class="font-display" style="font-size:17px;font-weight:700;">No orders yet</p><a href="/#catalogue" class="btn btn-primary btn-sm">Shop Sunglasses</a></div>':`<div style="display:flex;flex-direction:column;gap:12px;">${d.map(t=>`
              <div class="order-card">
                <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
                  <div><strong class="mono">${t.id}</strong> <span class="text-xs text-muted">${new Date(t.createdAt).toLocaleDateString("en-IN")}</span></div>
                  <div style="display:flex;gap:6px;"><span class="tag ${t.paymentMethod==="cod"?"tag-cod":"tag-upi"}">${t.paymentMethod.toUpperCase()}</span><span class="tag tag-wa">${t.orderStatus}</span></div>
                </div>
                <p class="text-sm text-muted">${t.items?.length||1} item(s) • <strong class="price" style="color:var(--ink);">${m(t.total)}</strong></p>
                ${t.awb?`<p class="text-xs">Tracking: <strong class="mono">${t.awb}</strong> (${t.courier})</p>`:""}
              </div>
            `).join("")}</div>`;else if(a==="wishlist"){const t=g.filter(e=>c.includes(e.id));l=t.length===0?'<div class="empty-state"><p class="font-display" style="font-size:17px;font-weight:700;">Your wishlist is empty</p><a href="/#catalogue" class="btn btn-primary btn-sm">Explore Frames</a></div>':`<div class="product-grid">${t.map(e=>`
              <article class="product-card">
                <a href="/product?id=${encodeURIComponent(e.id)}" class="card-media"><img src="${e.image}" alt="${b(e,"name",p)}" /></a>
                <div class="card-body">
                  <a href="/product?id=${encodeURIComponent(e.id)}" class="card-title">${b(e,"name",p)}</a>
                  <span class="card-price">${m(e.price)}</span>
                  <button type="button" class="btn btn-secondary btn-sm" data-unwish="${e.id}">Remove</button>
                </div>
              </article>
            `).join("")}</div>`}else l=r?`<div class="panel" style="max-width:440px;display:flex;flex-direction:column;gap:12px;">
              <p class="text-sm text-muted">Signed in with mobile OTP</p>
              <p class="font-display" style="font-size:20px;font-weight:700;">+91 ${r.mobile}</p>
              <button type="button" id="logout-btn" class="btn btn-secondary" style="align-self:flex-start;">Sign Out</button>
            </div>`:`<div class="panel" style="max-width:440px;">
              <h2 class="font-display" style="font-size:20px;font-weight:700;margin-bottom:6px;">Sign in with Mobile OTP</h2>
              <p class="text-muted text-sm" style="margin-bottom:14px;">No password needed. Enter your 10-digit mobile number.</p>
              ${n?`
                <p class="text-sm" style="margin-bottom:8px;">Demo OTP: <strong class="tag tag-upi mono">${n}</strong></p>
                <form id="otp-ver-form" style="display:flex;flex-direction:column;gap:10px;">
                  <input id="code-in" class="input mono" maxlength="4" inputmode="numeric" placeholder="4-digit OTP" required />
                  <button type="submit" class="btn btn-primary btn-block">Verify & Sign In</button>
                </form>
              `:`
                <form id="otp-send-form" style="display:flex;flex-direction:column;gap:10px;">
                  <input id="mob-in" class="input" maxlength="10" inputmode="numeric" placeholder="10-digit mobile number" required />
                  <button type="submit" class="btn btn-primary btn-block">Send OTP</button>
                </form>
              `}
            </div>`;o.innerHTML=`<h1 class="section-heading" style="margin-bottom:16px;">My Account</h1>${y}${l}`,o.querySelectorAll("[data-tab]").forEach(t=>t.addEventListener("click",()=>{a=t.dataset.tab,s()})),o.querySelectorAll("[data-unwish]").forEach(t=>t.addEventListener("click",()=>{E(t.dataset.unwish),s()})),document.getElementById("logout-btn")?.addEventListener("click",()=>{u(null),window.dispatchEvent(new CustomEvent("as:user")),s()}),document.getElementById("otp-send-form")?.addEventListener("submit",async t=>{if(t.preventDefault(),i=document.getElementById("mob-in").value.trim(),i!=="0000000000"&&!/^[6-9]\d{9}$/.test(i))return window.asToast("Enter valid 10-digit mobile");n=(await h(i)).demoCode||"1234",s()}),document.getElementById("otp-ver-form")?.addEventListener("submit",t=>{t.preventDefault(),document.getElementById("code-in").value.trim()===n?(u({mobile:i}),window.dispatchEvent(new CustomEvent("as:user")),n=null,s()):window.asToast("Incorrect OTP")})}window.addEventListener("as:lang",s);(async()=>(g=await f(),s()))();
