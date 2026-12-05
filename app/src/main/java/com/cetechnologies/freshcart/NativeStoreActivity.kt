package com.cetechnologies.freshcart

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.util.LruCache
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.NumberFormat
import java.util.Locale
import java.util.concurrent.Executors

open class NativeStoreActivity : AppCompatActivity() {
    private val forest = Color.rgb(17,57,42)
    private val leaf = Color.rgb(43,105,73)
    private val mint = Color.rgb(231,241,231)
    private val cream = Color.rgb(248,249,244)
    private val ink = Color.rgb(34,48,39)
    private val muted = Color.rgb(112,124,113)
    private val io = Executors.newFixedThreadPool(4)
    private val cache = object : LruCache<String,Bitmap>((Runtime.getRuntime().maxMemory()/10/1024).toInt()) {
        override fun sizeOf(key:String, value:Bitmap) = value.byteCount/1024
    }
    private lateinit var prefs: android.content.SharedPreferences
    private lateinit var content: FrameLayout
    private lateinit var nav: LinearLayout
    private var token = ""
    private var customer = JSONObject()
    private var products = mutableListOf<JSONObject>()
    private val cart = linkedMapOf<Int,Int>()
    private var category = "All"
    private var search = ""
    private var screen = "home"
    private var busy = false
    private val checkoutFields = mutableMapOf<String,EditText>()

    override fun onCreate(savedInstanceState:Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = getSharedPreferences("freshcart_native",MODE_PRIVATE)
        token = prefs.getString("token","").orEmpty()
        restoreCart()
        window.statusBarColor = forest
        window.navigationBarColor = forest
        val root = LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setBackgroundColor(cream) }
        val header = LinearLayout(this).apply {
            orientation=LinearLayout.HORIZONTAL; gravity=Gravity.CENTER_VERTICAL
            setPadding(dp(20),dp(15),dp(20),dp(15)); setBackgroundColor(forest)
        }
        val brand = LinearLayout(this).apply { orientation=LinearLayout.VERTICAL }
        brand.addView(label("FreshCart",23f,Color.WHITE,true))
        brand.addView(label("FRESH PICKS · DEMO STORE",9f,0xFFC7D9C9.toInt(),true))
        header.addView(brand,LinearLayout.LayoutParams(0,-2,1f))
        header.addView(label("✳",25f,0xFFE7C78E.toInt(),true))
        root.addView(header)
        content = FrameLayout(this)
        root.addView(content,LinearLayout.LayoutParams(-1,0,1f))
        nav = LinearLayout(this).apply {
            orientation=LinearLayout.HORIZONTAL; gravity=Gravity.CENTER
            setPadding(dp(6),dp(8),dp(6),dp(8)); setBackgroundColor(Color.WHITE); elevation=dp(10).toFloat()
        }
        root.addView(nav)
        setContentView(root)
        loadProducts()
        if(token.isNotBlank()) loadCustomer()
        showHome()
    }

    private fun dp(v:Int) = (v*resources.displayMetrics.density).toInt()
    private fun money(v:Double) = NumberFormat.getCurrencyInstance(Locale("en","IN")).apply { maximumFractionDigits=0 }.format(v)
    private fun toast(s:String) = Toast.makeText(this,s,Toast.LENGTH_SHORT).show()
    private fun label(s:String,size:Float,color:Int,bold:Boolean=false) = TextView(this).apply {
        text=s; textSize=size; setTextColor(color)
        typeface=Typeface.create("sans-serif",if(bold) Typeface.BOLD else Typeface.NORMAL)
        includeFontPadding=false; setLineSpacing(dp(2).toFloat(),1f); isSingleLine=false
        maxWidth=(resources.displayMetrics.widthPixels-dp(42)).coerceAtLeast(dp(140))
    }
    private fun shape(color:Int,r:Int) = GradientDrawable().apply { setColor(color); cornerRadius=dp(r).toFloat() }
    private fun card(color:Int, build:LinearLayout.()->Unit):MaterialCardView {
        val inner=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(15),dp(15),dp(15),dp(15)); build() }
        return MaterialCardView(this).apply {
            radius=dp(17).toFloat(); cardElevation=dp(2).toFloat(); strokeWidth=dp(1); strokeColor=0xFFE5EAE2.toInt()
            setCardBackgroundColor(color); addView(inner)
            layoutParams=LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(11) }
        }
    }
    private fun button(s:String, action:()->Unit) = MaterialButton(this).apply {
        text=s; textSize=12f; isAllCaps=false; setTextColor(Color.WHITE)
        backgroundTintList=android.content.res.ColorStateList.valueOf(leaf); cornerRadius=dp(13); minHeight=dp(44)
        setOnClickListener { action() }
        layoutParams=LinearLayout.LayoutParams(-1,-2).apply { topMargin=dp(4); bottomMargin=dp(5) }
    }
    private fun field(h:String,value:String="")=EditText(this).apply {
        hint=h; setText(value); textSize=13f; isSingleLine=true; setTextColor(ink); setHintTextColor(muted)
        setPadding(dp(14),dp(12),dp(14),dp(12)); background=shape(Color.WHITE,12)
        layoutParams=LinearLayout.LayoutParams(-1,-2).apply { bottomMargin=dp(9) }
    }
    private fun section(eyebrow:String,title:String):View {
        val box=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(0,dp(21),0,dp(12)) }
        box.addView(label(eyebrow,9f,leaf,true)); box.addView(label(title,24f,forest,true).apply { setPadding(0,dp(4),0,0) })
        return box
    }
    private fun page():LinearLayout {
        val body=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(18),dp(18),dp(18),dp(28)) }
        val scroll=ScrollView(this).apply {
            isFillViewport=true; isVerticalScrollBarEnabled=false; isHorizontalScrollBarEnabled=false
            overScrollMode=View.OVER_SCROLL_NEVER; addView(body,ViewGroup.LayoutParams(-1,-2))
        }
        content.removeAllViews(); content.addView(scroll,FrameLayout.LayoutParams(-1,-1))
        return body
    }
    private fun drawNav() {
        nav.removeAllViews()
        listOf(Triple("home","⌂","Home"),Triple("cart","▣","Bag " + cart.values.sum()),Triple("orders","↗","Orders"),Triple("account","◉","Account")).forEach { item ->
            val box=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; gravity=Gravity.CENTER; setPadding(dp(3),dp(3),dp(3),dp(3)); setOnClickListener { go(item.first) } }
            val active=screen==item.first
            box.addView(label(item.second,21f,if(active) leaf else muted,true).apply { gravity=Gravity.CENTER })
            box.addView(label(item.third,10f,if(active) forest else muted,active).apply { gravity=Gravity.CENTER; setPadding(0,dp(2),0,0) })
            nav.addView(box,LinearLayout.LayoutParams(0,-2,1f))
        }
    }
    private fun go(where:String) {
        screen=where; drawNav()
        when(where) { "home"->showHome(); "cart"->showCart(); "account"->showAccount(); "orders"->openOrders(); "checkout"->showCheckout() }
    }

    private fun showHome() {
        screen="home"; drawNav()
        val body=page()
        body.addView(card(forest) {
            addView(label("A FRESHER WAY TO SHOP",10f,0xFFD8E5D8.toInt(),true))
            addView(label("Eat fresh.\nLive better.",31f,Color.WHITE,true).apply { setPadding(0,dp(10),0,dp(8)) })
            addView(label("Explore carefully selected fruits, vegetables and everyday greens.",13f,0xFFE4ECE3.toInt()))
            addView(button("Explore fresh picks  →") { (body.parent as? ScrollView)?.smoothScrollTo(0,dp(260)) }.apply {
                backgroundTintList=android.content.res.ColorStateList.valueOf(0xFFE7C78E.toInt()); setTextColor(forest)
            })
            addView(label("DEMO STORE · SAMPLE STOCK · NO REAL FULFILMENT",9f,0xFFC7D9C9.toInt(),true).apply { setPadding(0,dp(10),0,0) })
        })
        body.addView(section("DISCOVER","Shop by category"))
        val chips=LinearLayout(this).apply { orientation=LinearLayout.HORIZONTAL }
        val chipScroll=HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled=false; addView(chips) }
        listOf("All","Fresh Fruits","Vegetables","Healthy Greens","Apples","Berries","Citrus","Exotic","Tropical").forEach { c ->
            val b=button(c) { category=c; showHome() }.apply {
                textSize=11f; setPadding(dp(10),0,dp(10),0)
                backgroundTintList=android.content.res.ColorStateList.valueOf(if(category==c) forest else Color.WHITE)
                setTextColor(if(category==c) Color.WHITE else forest)
            }
            chips.addView(b,LinearLayout.LayoutParams(-2,dp(39)).apply { rightMargin=dp(7) })
        }
        body.addView(chipScroll)
        body.addView(section("THE COLLECTION","Fresh picks for you"))
        val host=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL }
        val searchBox=field("Search fruits, vegetables and greens",search)
        searchBox.addTextChangedListener(object:TextWatcher {
            override fun beforeTextChanged(s:CharSequence?,start:Int,count:Int,after:Int){}
            override fun onTextChanged(s:CharSequence?,start:Int,before:Int,count:Int) { search=s?.toString().orEmpty(); renderProducts(host) }
            override fun afterTextChanged(s:Editable?){}
        })
        body.addView(searchBox)
        body.addView(host)
        if(products.isEmpty()) host.addView(emptyCard("Preparing your fresh catalogue","The latest sample products are loading."))
        else renderProducts(host)
        body.addView(label("FreshCart is a CE Technologies demonstration. Product availability and order statuses are sample data.",10f,muted).apply { setPadding(0,dp(18),0,0) })
    }
    private fun renderProducts(host:LinearLayout) {
        host.removeAllViews()
        val filtered=products.filter { p ->
            val cat=p.optString("category")
            val catMatch=category=="All" || when(category) {
                "Fresh Fruits"->cat in listOf("Berries","Citrus","Exotic","Apples","Tropical")
                "Vegetables"->cat=="Vegetables"
                "Healthy Greens"->cat=="Healthy Greens" || cat=="Greens"
                else->cat.equals(category,true)
            }
            val terms=search.trim().lowercase(Locale.ROOT).split(Regex("\\s+")).filter { it.isNotBlank() }
            val searchable=listOf(p.optString("name"),cat,p.optString("tag"),p.optString("unit"),p.optString("description")).joinToString(" ").lowercase(Locale.ROOT)
            catMatch && terms.all { searchable.contains(it) }
        }
        if(filtered.isEmpty()) { host.addView(emptyCard("No matching products","Try another search or category.")); return }
        filtered.chunked(2).forEach { pair ->
            val row=LinearLayout(this).apply { orientation=LinearLayout.HORIZONTAL }
            pair.forEach { p -> row.addView(productCard(p),LinearLayout.LayoutParams(0,-2,1f).apply { leftMargin=dp(5); rightMargin=dp(5); topMargin=dp(7); bottomMargin=dp(7) }) }
            if(pair.size==1) row.addView(View(this),LinearLayout.LayoutParams(0,1,1f))
            host.addView(row)
        }
    }
    private fun productCard(p:JSONObject):View {
        val card=MaterialCardView(this).apply { radius=dp(16).toFloat(); cardElevation=dp(2).toFloat(); strokeWidth=dp(1); strokeColor=0xFFE6EBE3.toInt(); setCardBackgroundColor(Color.WHITE) }
        val inner=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(9),dp(9),dp(9),dp(11)) }
        val image=ImageView(this).apply { layoutParams=LinearLayout.LayoutParams(-1,dp(112)); scaleType=ImageView.ScaleType.CENTER_CROP; background=shape(mint,12) }
        inner.addView(image); loadImage(p.optString("image"),image)
        inner.addView(label(p.optString("name","Fresh product"),13f,ink,true).apply { minHeight=dp(40); setPadding(0,dp(8),0,0); maxLines=2 })
        inner.addView(label(p.optString("unit"),10f,muted).apply { setPadding(0,dp(3),0,0) })
        inner.addView(label(money(p.optDouble("price")),15f,forest,true).apply { setPadding(0,dp(7),0,dp(7)) })
        inner.addView(button(if(p.optInt("stock")>0) "Add to bag  +" else "Out of stock") {
            if(p.optInt("stock")>0) { addToCart(p); toast("Added to your bag") }
        }.apply { isEnabled=p.optInt("stock")>0; textSize=10f })
        card.addView(inner); card.setOnClickListener { productDetails(p) }
        return card
    }
    private fun productDetails(p:JSONObject) {
        val box=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(18),dp(8),dp(18),dp(8)) }
        val image=ImageView(this).apply { layoutParams=LinearLayout.LayoutParams(-1,dp(175)); scaleType=ImageView.ScaleType.CENTER_CROP; background=shape(mint,14) }
        box.addView(image); loadImage(p.optString("image"),image)
        box.addView(label(p.optString("name"),22f,forest,true).apply { setPadding(0,dp(12),0,dp(5)) })
        box.addView(label(p.optString("category")+" · "+p.optString("unit"),11f,muted))
        box.addView(label(money(p.optDouble("price")),19f,forest,true).apply { setPadding(0,dp(10),0,dp(6)) })
        box.addView(label(p.optString("description").ifBlank { "A fresh pick from the FreshCart sample catalogue." },13f,ink))
        AlertDialog.Builder(this).setView(box).setNegativeButton("Close",null).setPositiveButton("Add to bag") { _,_ ->
            if(p.optInt("stock")>0) { addToCart(p); toast("Added to your bag") } else toast("Out of stock")
        }.show()
    }

    private fun showCart() {
        screen="cart"; drawNav()
        val body=page()
        body.addView(section("YOUR BAG","Shopping bag"))
        body.addView(label("Your selected fresh picks, ready for demo checkout.",12f,muted).apply { setPadding(0,0,0,dp(14)) })
        if(cart.isEmpty()) {
            body.addView(emptyCard("Your bag is waiting","Explore the catalogue and add your favourite sample products."))
            body.addView(button("Explore products  →") { go("home") }); return
        }
        cart.toMap().forEach { (id,qty) -> products.firstOrNull { it.optInt("id")==id }?.let { body.addView(cartRow(it,qty)) } }
        body.addView(card(Color.WHITE) {
            addView(label("ORDER SUMMARY",10f,muted,true))
            addView(label("Subtotal",12f,ink).apply { setPadding(0,dp(10),0,dp(5)) })
            addView(label(money(cartTotal()),24f,forest,true))
            addView(label("Delivery fee: ₹0 · Demo only",10f,muted).apply { setPadding(0,dp(4),0,dp(12)) })
            addView(button("Continue to checkout  →") { if(requireSignIn()) go("checkout") })
        })
        body.addView(button("Continue shopping") { go("home") }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(Color.WHITE); setTextColor(forest) })
    }
    private fun cartRow(p:JSONObject,qty:Int)=card(Color.WHITE) {
        val row=LinearLayout(this@NativeStoreActivity).apply { gravity=Gravity.CENTER_VERTICAL }
        val img=ImageView(this@NativeStoreActivity).apply { layoutParams=LinearLayout.LayoutParams(dp(72),dp(72)); scaleType=ImageView.ScaleType.CENTER_CROP; background=shape(mint,10) }
        loadImage(p.optString("image"),img); row.addView(img)
        val info=LinearLayout(this@NativeStoreActivity).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(10),0,dp(4),0) }
        info.addView(label(p.optString("name"),13f,ink,true))
        info.addView(label(money(p.optDouble("price"))+" / "+p.optString("unit"),10f,muted).apply { setPadding(0,dp(4),0,dp(6)) })
        val controls=LinearLayout(this@NativeStoreActivity).apply { gravity=Gravity.CENTER_VERTICAL }
        controls.addView(smallButton("−") { quantity(p,-1) })
        controls.addView(label(qty.toString(),13f,forest,true).apply { gravity=Gravity.CENTER; setPadding(dp(12),0,dp(12),0) })
        controls.addView(smallButton("+") { quantity(p,1) })
        info.addView(controls); row.addView(info,LinearLayout.LayoutParams(0,-2,1f))
        row.addView(label(money(p.optDouble("price")*qty),13f,forest,true)); addView(row)
    }
    private fun smallButton(s:String,action:()->Unit)=MaterialButton(this).apply {
        text=s; textSize=14f; isAllCaps=false; setTextColor(forest); backgroundTintList=android.content.res.ColorStateList.valueOf(mint)
        cornerRadius=dp(10); minWidth=dp(36); minHeight=dp(34); setPadding(0,0,0,0); setOnClickListener { action() }
    }

    private fun showAccount() {
        screen="account"; drawNav()
        val body=page()
        body.addView(section("YOUR ACCOUNT","Profile & addresses"))
        if(token.isBlank()) { authForm(body); return }
        body.addView(card(Color.WHITE) {
            addView(label("SIGNED IN",9f,leaf,true))
            addView(label(customer.optString("name","FreshCart customer"),21f,forest,true).apply { setPadding(0,dp(5),0,dp(3)) })
            addView(label(customer.optString("email"),12f,muted))
            addView(button("Refresh profile") { loadCustomer() }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(mint); setTextColor(forest) })
        })
        body.addView(section("PROFILE","Your details"))
        val name=field("Full name",customer.optString("name")); body.addView(name)
        body.addView(button("Save profile") {
            apiCall("PATCH","/api/customer/profile",JSONObject().put("name",name.text.toString().trim()),"Updating profile…") { customer=it.optJSONObject("customer")?:customer; showAccount() }
        })
        body.addView(section("ADDRESS BOOK","Saved delivery addresses"))
        val host=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL }; body.addView(host); loadAddresses(host)
        body.addView(button("＋  Add new address") { addressDialog { showAccount() } })
        body.addView(button("My orders  →") { openOrders() }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(mint); setTextColor(forest) })
        body.addView(button("Sign out") {
            token=""; customer=JSONObject(); prefs.edit().remove("token").apply(); showAccount()
        }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(Color.WHITE); setTextColor(0xFF9C3939.toInt()) })
    }
    private fun authForm(body:LinearLayout) {
        body.addView(card(Color.WHITE) {
            addView(label("Welcome to FreshCart",20f,forest,true))
            addView(label("Sign in to save your sample bag and view demo orders.",12f,muted).apply { setPadding(0,dp(5),0,dp(12)) })
        })
        var register=false
        val form=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL }; body.addView(form)
        fun draw() {
            form.removeAllViews()
            val name=if(register) field("Full name") else null
            val email=field("Email address")
            val password=field("Password")
            password.inputType=android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
            name?.let { form.addView(it) }; form.addView(email); form.addView(password)
            form.addView(label(if(register) "Password must be at least 10 characters." else "Use your FreshCart demo account.",10f,muted).apply { setPadding(0,dp(4),0,dp(8)) })
            form.addView(button(if(register) "Create demo account" else "Sign in") {
                val payload=JSONObject().put("email",email.text.toString().trim()).put("password",password.text.toString())
                if(register) payload.put("name",name?.text.toString().trim())
                apiCall("POST",if(register) "/api/auth/register" else "/api/auth/login",payload,"Signing in…") {
                    token=it.optString("token"); customer=it.optJSONObject("customer")?:JSONObject()
                    prefs.edit().putString("token",token).apply(); showAccount()
                }
            })
            form.addView(button(if(register) "Already registered? Sign in" else "New here? Create account") {
                register=!register; draw()
            }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(Color.WHITE); setTextColor(forest) })
        }
        draw()
    }
    private fun loadCustomer() {
        apiCall("GET","/api/auth/me",null,"Refreshing account…",true) {
            customer=it.optJSONObject("customer")?:customer
            if(screen=="account") showAccount()
        }
    }
    private fun loadAddresses(host:LinearLayout) {
        apiCall("GET","/api/customer/addresses",null,"Loading addresses…",true) { result ->
            host.removeAllViews()
            val arr=result.optJSONArray("addresses")?:JSONArray()
            if(arr.length()==0) host.addView(emptyCard("No saved addresses yet","Add a sample address to speed up demo checkout."))
            for(i in 0 until arr.length()) {
                val a=arr.optJSONObject(i)?:continue
                host.addView(card(Color.WHITE) {
                    addView(label(a.optString("label","Address")+(if(a.optInt("is_default")==1) " · DEFAULT" else ""),12f,forest,true))
                    val details=listOf(a.optString("recipient_name"),a.optString("line1"),a.optString("city"),a.optString("pincode"),a.optString("phone")).filter { it.isNotBlank() }.joinToString("\n")
                    addView(label(details,11f,muted).apply { setPadding(0,dp(7),0,dp(8)) })
                    if(a.optInt("is_default")!=1) addView(button("Make default") {
                        apiCall("PATCH","/api/customer/addresses/"+a.optInt("id")+"/default",JSONObject(),"Updating address…") { showAccount() }
                    })
                    addView(button("Delete address") {
                        AlertDialog.Builder(this@NativeStoreActivity).setMessage("Delete this saved sample address?")
                            .setNegativeButton("Cancel",null).setPositiveButton("Delete") { _,_ ->
                                apiCall("DELETE","/api/customer/addresses/"+a.optInt("id"),null,"Deleting address…") { showAccount() }
                            }.show()
                    }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(Color.WHITE); setTextColor(0xFF9C3939.toInt()) })
                })
            }
        }
    }
    private fun addressDialog(after:(()->Unit)?=null) {
        val box=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(18),dp(8),dp(18),0) }
        val fields=listOf(field("Label (Home / Work)","Home"),field("Recipient name"),field("10-digit phone"),field("Street address"),field("City"),field("6-digit PIN"))
        fields[2].inputType=android.text.InputType.TYPE_CLASS_PHONE
        fields[5].inputType=android.text.InputType.TYPE_CLASS_NUMBER
        fields.forEach { box.addView(it) }
        val dialog=AlertDialog.Builder(this).setTitle("Add a sample address").setView(box).setNegativeButton("Cancel",null).setPositiveButton("Save address",null).create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val payload=JSONObject().put("label",fields[0].text.toString().trim()).put("recipient_name",fields[1].text.toString().trim())
                    .put("phone",fields[2].text.toString().trim()).put("line1",fields[3].text.toString().trim())
                    .put("city",fields[4].text.toString().trim()).put("pincode",fields[5].text.toString().trim())
                apiCall("POST","/api/customer/addresses",payload,"Saving address…") { dialog.dismiss(); after?.invoke()?:showAccount() }
            }
        }
        dialog.show()
    }

    private fun showCheckout() {
        screen="checkout"; drawNav()
        val body=page()
        body.addView(section("DEMO CHECKOUT","Delivery details"))
        if(cart.isEmpty()) { body.addView(emptyCard("Your bag is empty","Add products before continuing.")); body.addView(button("Back to shop") { go("home") }); return }
        val subtotal=cartTotal()
        body.addView(card(Color.WHITE) {
            addView(label("ORDER SUMMARY",10f,muted,true))
            cart.forEach { entry ->
                val p=products.firstOrNull { it.optInt("id")==entry.key } ?: return@forEach
                addView(label(p.optString("name")+" × "+entry.value+"    "+money(p.optDouble("price")*entry.value),12f,ink).apply { setPadding(0,dp(8),0,0) })
            }
            addView(label("TOTAL  "+money(subtotal),19f,forest,true).apply { setPadding(0,dp(12),0,0) })
        })
        body.addView(section("DELIVERY","Where should the sample order go?"))
        val saved=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL }; body.addView(saved)
        apiCall("GET","/api/customer/addresses",null,"Loading saved addresses…",true) { result ->
            saved.removeAllViews()
            val arr=result.optJSONArray("addresses")?:JSONArray()
            for(i in 0 until arr.length()) {
                val a=arr.optJSONObject(i)?:continue
                saved.addView(button("Use "+a.optString("label")+" · "+a.optString("line1")) {
                    checkoutFields["name"]?.setText(a.optString("recipient_name"))
                    checkoutFields["phone"]?.setText(a.optString("phone"))
                    checkoutFields["pincode"]?.setText(a.optString("pincode"))
                    checkoutFields["line1"]?.setText(a.optString("line1"))
                    checkoutFields["city"]?.setText(a.optString("city"))
                }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(mint); setTextColor(forest) })
            }
        }
        checkoutFields.clear()
        val name=field("Recipient name",customer.optString("name"))
        val phone=field("10-digit phone number").apply { inputType=android.text.InputType.TYPE_CLASS_PHONE }
        val line=field("Street address")
        val city=field("City")
        val pin=field("6-digit PIN code").apply { inputType=android.text.InputType.TYPE_CLASS_NUMBER }
        checkoutFields["name"]=name; checkoutFields["phone"]=phone; checkoutFields["line1"]=line; checkoutFields["city"]=city; checkoutFields["pincode"]=pin
        listOf(name,phone,line,city,pin).forEach { body.addView(it) }
        body.addView(card(0xFFF0F4EC.toInt()) {
            addView(label("DEMO PAYMENT",10f,forest,true))
            addView(label("Cash on Delivery — demo selection",13f,ink,true).apply { setPadding(0,dp(5),0,dp(3)) })
            addView(label("No money is collected or processed. This does not create a real delivery.",10f,muted))
        })
        body.addView(button("Place demo order  →") {
            if(busy) return@button
            val address=JSONObject().put("name",name.text.toString().trim()).put("phone",phone.text.toString().trim())
                .put("line1",line.text.toString().trim()).put("city",city.text.toString().trim()).put("pincode",pin.text.toString().trim())
            if(address.optString("name").length<2 || address.optString("phone").length<10 || address.optString("line1").length<5 ||
                address.optString("city").length<2 || !address.optString("pincode").matches(Regex("[0-9]{6}"))) {
                toast("Please complete all delivery details"); return@button
            }
            val items=JSONArray()
            cart.forEach { items.put(JSONObject().put("id",it.key).put("quantity",it.value)) }
            apiCall("POST","/api/orders",JSONObject().put("items",items).put("deliveryAddress",address),"Placing your demo order…") { result ->
                cart.clear(); saveCart(); drawNav()
                val order=result.optJSONObject("order")?:JSONObject()
                AlertDialog.Builder(this).setTitle("Demo order placed")
                    .setMessage("Reference: "+order.optString("orderNumber")+"\nTotal: "+money(order.optDouble("total",subtotal))+"\n\nThis is a demonstration only. No payment or delivery will occur.")
                    .setPositiveButton("View my orders") { _,_ -> openOrders() }
                    .setNegativeButton("Continue shopping") { _,_ -> go("home") }.show()
            }
        })
        body.addView(button("Back to bag") { go("cart") }.apply { backgroundTintList=android.content.res.ColorStateList.valueOf(Color.WHITE); setTextColor(forest) })
    }

    private fun openOrders() {
        if(token.isBlank()) { go("account"); toast("Sign in to view your demo orders"); return }
        startActivity(android.content.Intent(this,PremiumOrdersActivity::class.java).putExtra(PremiumOrdersActivity.EXTRA_TOKEN,token))
    }
    private fun requireSignIn():Boolean {
        if(token.isNotBlank()) return true
        toast("Sign in before checkout"); go("account"); return false
    }

    private fun loadProducts() {
        io.execute {
            try {
                val result=FreshCartApi.request("/api/products")
                if(result.code !in 200..299 || !result.body.optBoolean("success")) throw IllegalStateException(FreshCartApi.error(result))
                val array=result.body.optJSONArray("products")?:JSONArray()
                val loaded=mutableListOf<JSONObject>()
                for(i in 0 until array.length()) array.optJSONObject(i)?.let { loaded.add(it) }
                runOnUiThread { products=loaded; if(screen=="home") showHome() }
            } catch(e:Exception) {
                runOnUiThread {
                    if(screen=="home") { val body=page(); body.addView(emptyCard("Catalogue unavailable",e.message?: "Check your connection and retry.")); body.addView(button("Retry") { loadProducts() }) }
                }
            }
        }
    }
    private fun apiCall(method:String,path:String,payload:JSONObject?,loading:String,silent:Boolean=false,success:(JSONObject)->Unit) {
        if(busy) return
        busy=true
        if(!silent) toast(loading)
        io.execute {
            try {
                val result=FreshCartApi.request(path,method,token.takeIf { it.isNotBlank() },payload)
                if(result.code !in 200..299 || !result.body.optBoolean("success",result.code in 200..299)) {
                    if(result.code==401) { token=""; prefs.edit().remove("token").apply() }
                    throw IllegalStateException(FreshCartApi.error(result))
                }
                runOnUiThread { busy=false; success(result.body) }
            } catch(e:Exception) {
                runOnUiThread {
                    busy=false
                    AlertDialog.Builder(this).setTitle("FreshCart").setMessage(e.message?: "Something went wrong. Please retry.").setPositiveButton("OK",null).show()
                    if(screen=="account" && token.isBlank()) showAccount()
                }
            }
        }
    }
    private fun addToCart(p:JSONObject) {
        val id=p.optInt("id"); val next=(cart[id]?:0)+1
        if(next>p.optInt("stock")) { toast("Sample stock limit reached"); return }
        cart[id]=next; saveCart(); drawNav()
    }
    private fun quantity(p:JSONObject,delta:Int) {
        val id=p.optInt("id"); val next=(cart[id]?:0)+delta
        if(next<=0) cart.remove(id) else if(next<=p.optInt("stock")) cart[id]=next else toast("Sample stock limit reached")
        saveCart(); showCart()
    }
    private fun cartTotal():Double=cart.entries.sumOf { entry -> (products.firstOrNull { it.optInt("id")==entry.key }?.optDouble("price")?:0.0)*entry.value }
    private fun saveCart() {
        val a=JSONArray()
        cart.forEach { a.put(JSONObject().put("id",it.key).put("quantity",it.value)) }
        prefs.edit().putString("cart",a.toString()).apply()
    }
    private fun restoreCart() {
        try {
            val a=JSONArray(prefs.getString("cart","[]"))
            for(i in 0 until a.length()) { val x=a.optJSONObject(i)?:continue; val id=x.optInt("id"); val qty=x.optInt("quantity"); if(id>0 && qty>0) cart[id]=qty.coerceAtMost(100) }
        } catch(_:Exception) { cart.clear() }
    }
    private fun loadImage(url:String,target:ImageView) {
        if(!url.startsWith("https://")) return
        target.tag=url
        val cached=cache.get(url)
        if(cached!=null) { target.setImageBitmap(cached); return }
        io.execute {
            try {
                val c=URL(url).openConnection() as HttpURLConnection
                c.connectTimeout=10000; c.readTimeout=12000
                val bitmap=c.inputStream.use { BitmapFactory.decodeStream(it) }; c.disconnect()
                if(bitmap!=null) { cache.put(url,bitmap); runOnUiThread { if(target.tag==url) target.setImageBitmap(bitmap) } }
            } catch(_:Exception) {}
        }
    }
    private fun emptyCard(title:String,message:String)=card(Color.WHITE) {
        addView(label(title,17f,forest,true))
        addView(label(message,12f,muted).apply { setPadding(0,dp(6),0,0) })
    }
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        when(screen) { "checkout"->go("cart"); "cart","account","orders"->go("home"); else->super.onBackPressed() }
    }
    override fun onDestroy() { super.onDestroy(); io.shutdownNow() }
}
