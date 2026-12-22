(() => {
  "use strict";
  const init = () => {
    const trigger = document.querySelector(".navbar .search-button");
    const catalogueInput = document.querySelector("#fc-search");
    const categories = document.querySelector("#fc-categories");
    if (!trigger || !catalogueInput || document.querySelector("#fc-search-dialog")) return;

    const dialog = document.createElement("dialog");
    dialog.id = "fc-search-dialog";
    dialog.setAttribute("aria-labelledby","fc-search-dialog-title");
    dialog.innerHTML = `
      <div class="fc-search-dialog__inner">
        <div class="fc-search-dialog__top">
          <div><span class="fc-search-dialog__eyebrow">FRESHCART DISCOVERY</span><h2 class="fc-search-dialog__title" id="fc-search-dialog-title">Find something fresh.</h2></div>
          <button class="fc-search-dialog__close" type="button" aria-label="Close search">×</button>
        </div>
        <label class="fc-search-dialog__field"><span aria-hidden="true">⌕</span><input type="search" id="fc-search-dialog-input" placeholder="Search fruits, vegetables…" autocomplete="off" enterkeyhint="search" aria-label="Search the FreshCart catalogue"></label>
        <div class="fc-search-dialog__suggestions" aria-label="Popular searches">
          <button type="button" data-query="Apples">Apples</button><button type="button" data-query="Bananas">Bananas</button><button type="button" data-query="Berries">Berries</button><button type="button" data-query="Vegetables">Vegetables</button><button type="button" data-query="Healthy Greens">Healthy greens</button>
        </div>
        <div class="fc-search-dialog__status" id="fc-search-dialog-status" role="status" aria-live="polite">Start typing to filter the catalogue instantly.</div>
        <div class="fc-search-dialog__footer"><button class="fc-search-dialog__submit" type="button">View results ↗</button></div>
      </div>`;
    document.body.appendChild(dialog);

    const input = dialog.querySelector("#fc-search-dialog-input");
    const status = dialog.querySelector("#fc-search-dialog-status");
    const close = () => { if (dialog.open) dialog.close(); };
    const sync = value => {
      catalogueInput.value = value;
      catalogueInput.dispatchEvent(new Event("input",{bubbles:true}));
      const count = document.querySelector("#fc-result-count")?.textContent?.trim();
      status.innerHTML = value
        ? `Live catalogue search for <strong>${escapeHtml(value)}</strong>. ${escapeHtml(count || "Results updating…")}`
        : "Start typing to filter the catalogue instantly.";
    };
    const escapeHtml = value => String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
    const open = () => {
      input.value = catalogueInput.value;
      sync(input.value);
      if (typeof dialog.showModal === "function") dialog.showModal();
      else { dialog.setAttribute("open",""); }
      requestAnimationFrame(()=>input.focus());
    };
    trigger.addEventListener("click",open);
    input.addEventListener("input",()=>sync(input.value));
    dialog.querySelector(".fc-search-dialog__close").addEventListener("click",close);
    dialog.querySelector(".fc-search-dialog__submit").addEventListener("click",()=>{
      close();
      document.querySelector("#products")?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
    });
    dialog.querySelectorAll("[data-query]").forEach(button=>button.addEventListener("click",()=>{
      input.value=button.dataset.query;sync(input.value);input.focus();
    }));
    input.addEventListener("keydown",event=>{
      if(event.key==="Enter"){event.preventDefault();dialog.querySelector(".fc-search-dialog__submit").click();}
    });
    dialog.addEventListener("click",event=>{if(event.target===dialog)close();});
    dialog.addEventListener("close",()=>trigger.focus());
    if(categories){
      const observer=new MutationObserver(()=>{if(dialog.open && input.value)sync(input.value);});
      const count=document.querySelector("#fc-result-count");
      if(count)observer.observe(count,{childList:true,subtree:true,characterData:true});
    }
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});
  else init();
})();