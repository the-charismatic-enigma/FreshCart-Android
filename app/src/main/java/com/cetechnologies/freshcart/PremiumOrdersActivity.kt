package com.cetechnologies.freshcart
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.*
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import org.json.*
import java.net.HttpURLConnection
import java.net.URL
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.*
import java.util.concurrent.Executors

class PremiumOrdersActivity:AppCompatActivity(){
 companion object{const val EXTRA_TOKEN="freshcart_native_order_token"}
 private val io=Executors.newSingleThreadExecutor()
 private lateinit var body:LinearLayout
 private lateinit var refresh:MaterialButton
 private var token=""
 private var orders=JSONArray()
 private val forest=Color.rgb(17,57,42);private val leaf=Color.rgb(43,91,66);private val cream=Color.rgb(247,248,242);private val muted=Color.rgb(112,124,113);private val gold=Color.rgb(190,151,83)
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);token=intent.getStringExtra(EXTRA_TOKEN).orEmpty();if(token.isBlank()){finish();return};window.statusBarColor=forest;window.navigationBarColor=forest;WindowCompat.setDecorFitsSystemWindows(window,false);build();load()}
 private fun build(){
  val root=col(forest).apply{clipChildren=true;clipToPadding=true};val header=col(forest).apply{setPadding(dp(20),dp(22),dp(20),dp(22));clipChildren=true;clipToPadding=true}
  val row=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL;clipChildren=true;clipToPadding=true}
  row.addView(label("‹",34f,Color.WHITE,true).apply{setPadding(0,0,dp(15),0);setOnClickListener{finish()}})
  row.addView(col(forest).apply{addView(label("FRESHCART  /  ACCOUNT",9f,0xFFBFD0C0.toInt(),true));addView(label("My orders",27f,Color.WHITE,true))},LinearLayout.LayoutParams(0,-2,1f))
  refresh=button("↻  Refresh"){load()};row.addView(refresh);header.addView(row)
  header.addView(label("Your order history, neatly organised in one place.",12f,0xFFDCE7DC.toInt()).apply{setPadding(0,dp(12),0,0)})
  root.addView(header)
  val scroll=ScrollView(this).apply{isFillViewport=true;isHorizontalScrollBarEnabled=false;isVerticalScrollBarEnabled=false;overScrollMode=View.OVER_SCROLL_NEVER;clipChildren=true;clipToPadding=true;setPadding(0,0,0,0)};body=col(cream).apply{setPadding(dp(16),dp(18),dp(16),dp(28));clipChildren=true;clipToPadding=true};scroll.addView(body,android.widget.FrameLayout.LayoutParams(-1,-2));root.addView(scroll,LinearLayout.LayoutParams(-1,0,1f));setContentView(root)
  ViewCompat.setOnApplyWindowInsetsListener(root){view,windowInsets->
   val safeInsets=windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
   view.setPadding(safeInsets.left,safeInsets.top,safeInsets.right,safeInsets.bottom)
   windowInsets
  }
  ViewCompat.requestApplyInsets(root)
  WindowCompat.getInsetsController(window,root).apply{isAppearanceLightStatusBars=false;isAppearanceLightNavigationBars=false}
 }
 private fun load(){
  refresh.isEnabled=false;refresh.text="Loading…";body.removeAllViews();body.addView(label("Loading your order history…",15f,forest,true))
  io.execute{try{
   val c=(URL("https://freshcart-gateway.vidhukrishna3615.workers.dev/api/orders").openConnection() as HttpURLConnection).apply{requestMethod="GET";connectTimeout=15000;readTimeout=20000;setRequestProperty("Authorization","Bearer "+token);setRequestProperty("Accept","application/json");setRequestProperty("Cache-Control","no-cache")}
   val code=c.responseCode;val raw=(if(code in 200..299)c.inputStream else c.errorStream).bufferedReader().use{it.readText()};c.disconnect()
   if(code !in 200..299)throw IllegalStateException(if(code==401||code==403)"Your sign-in session expired. Sign in again on FreshCart." else "Unable to load orders. Please retry.")
   val parsed=JSONObject(raw);if(!parsed.optBoolean("success"))throw IllegalStateException("Unexpected order service response.")
   val list=parsed.optJSONArray("orders")?:JSONArray();runOnUiThread{orders=list;render()}
  }catch(e:Exception){runOnUiThread{refresh.isEnabled=true;refresh.text="↻  Retry";body.removeAllViews();body.addView(card{addView(label("We couldn't load your orders",19f,forest,true));addView(label(e.message?:"Check your connection and retry.",12f,muted).apply{setPadding(0,dp(8),0,dp(12))});addView(button("Try again"){load()})})}}}
 }
 private fun render(){
  refresh.isEnabled=true;refresh.text="↻  Refresh";body.removeAllViews()
  val total=orders.length()
  val active=(0 until total).count{group(orders.optJSONObject(it)?.optString("status"))=="active"}
  val done=(0 until total).count{group(orders.optJSONObject(it)?.optString("status"))=="delivered"}
  val cancelled=(0 until total).count{group(orders.optJSONObject(it)?.optString("status"))=="cancelled"}
  body.addView(LinearLayout(this).apply{
   orientation=LinearLayout.VERTICAL
   addView(LinearLayout(this@PremiumOrdersActivity).apply{
    addView(stat("TOTAL ORDERS",total.toString()),LinearLayout.LayoutParams(0,-2,1f))
    addView(stat("IN PROGRESS",active.toString()),LinearLayout.LayoutParams(0,-2,1f).apply{leftMargin=dp(10)})
   })
   addView(LinearLayout(this@PremiumOrdersActivity).apply{
    addView(stat("COMPLETED",done.toString()),LinearLayout.LayoutParams(0,-2,1f))
    addView(stat("CANCELLED",cancelled.toString()),LinearLayout.LayoutParams(0,-2,1f).apply{leftMargin=dp(10)})
   }.apply{layoutParams=LinearLayout.LayoutParams(-1,-2).apply{topMargin=dp(10)}})
  }.apply{layoutParams=LinearLayout.LayoutParams(-1,-2)})
  body.addView(label("ORDER HISTORY",9f,muted,true).apply{letterSpacing=.13f;setPadding(dp(3),dp(24),0,dp(10))})
  if(total==0)body.addView(card{addView(label("Your order history is empty",18f,forest,true));addView(label("Orders you place will appear here, along with their latest status.",12f,muted).apply{setPadding(0,dp(7),0,0)})})
  else for(i in 0 until total)orders.optJSONObject(i)?.let{body.addView(orderCard(it))}
  body.addView(label("A NOTE ABOUT TRACKING",9f,gold,true).apply{setPadding(dp(3),dp(18),0,dp(5))})
  body.addView(label("Order stages shown here are demonstration updates. Live driver location, real dispatch and delivery confirmation are not available in this demo.",10f,muted))
 }
 private fun orderCard(o:JSONObject)=card{
  val items=o.optJSONArray("items")?:JSONArray()
  addView(LinearLayout(this@PremiumOrdersActivity).apply{gravity=Gravity.CENTER_VERTICAL;addView(col(Color.WHITE).apply{addView(label("ORDER REFERENCE",8f,muted,true));addView(label(o.optString("order_number","Order"),15f,forest,true).apply{setPadding(0,dp(4),0,dp(2))});addView(label(date(o.optString("created_at")),9f,muted))},LinearLayout.LayoutParams(0,-2,1f));addView(label(money(o.optDouble("total")),17f,forest,true))})
  addView(label(summary(items),11f,muted).apply{setPadding(0,dp(12),0,dp(10))})
  addView(LinearLayout(this@PremiumOrdersActivity).apply{gravity=Gravity.CENTER_VERTICAL;addView(pill(o.optString("status")),LinearLayout.LayoutParams(0,-2,1f));addView(button("View order details  →"){details(o)})})
 }
 private fun details(o:JSONObject){
  body.removeAllViews();body.addView(LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL;addView(label("‹",30f,forest,true).apply{setPadding(0,0,dp(12),0);setOnClickListener{render()}});addView(label("Order details",23f,forest,true))})
  body.addView(card{addView(label(o.optString("order_number","Order"),17f,forest,true));addView(label("Placed "+date(o.optString("created_at")),10f,muted).apply{setPadding(0,dp(4),0,dp(10))});addView(label("TOTAL  "+money(o.optDouble("total")),16f,forest,true));addView(pill(o.optString("status")))})
  body.addView(label("ORDER PROGRESS",9f,muted,true).apply{setPadding(dp(3),dp(18),0,dp(9))});body.addView(card{timeline(o.optString("status","placed"))})
  body.addView(label("ITEMS IN THIS ORDER",9f,muted,true).apply{setPadding(dp(3),dp(18),0,dp(9))})
  val items=o.optJSONArray("items")?:JSONArray();body.addView(card{for(i in 0 until items.length()){val x=items.optJSONObject(i)?:continue;addView(LinearLayout(this@PremiumOrdersActivity).apply{gravity=Gravity.CENTER_VERTICAL;addView(label(x.optString("product_name","Product")+" × "+x.optInt("quantity",1),11f,forest),LinearLayout.LayoutParams(0,-2,1f));addView(label(money(x.optDouble("unit_price")*x.optInt("quantity",1)),12f,forest,true))});if(i<items.length()-1)addView(divider())}})
  val address=o.opt("delivery_address");if(address!=null&&address!=JSONObject.NULL){body.addView(label("DELIVERY ADDRESS",10f,muted,true).apply{setPadding(dp(3),dp(18),0,dp(9))});body.addView(card{addView(label(addressString(address),11f,forest))})}
  body.addView(button("Back to order history"){render()})
 }
 private fun LinearLayout.timeline(status:String){
  val key=status.lowercase(Locale.ROOT).replace("_","").replace("-","").replace(" ","")
  if(key=="cancelled"||key=="canceled"){addView(label("Order cancelled",15f,Color.rgb(160,60,60),true));addView(label("This saved demo status does not represent a real delivery.",11f,muted));return}
  val steps=listOf("placed" to "Order placed","confirmed" to "Order confirmed","preparing" to "Preparing your order","dispatched" to "Out for delivery · demo","delivered" to "Marked as delivered · demo")
  val current=steps.indexOfFirst{it.first==key}.coerceAtLeast(0)
  steps.forEachIndexed{i,s->addView(LinearLayout(this@PremiumOrdersActivity).apply{gravity=Gravity.CENTER_VERTICAL;val dot=label(if(i<current)"✓" else (i+1).toString(),11f,Color.WHITE,true).apply{gravity=Gravity.CENTER;background=shape(if(i<=current)leaf else 0xFFBFC8BE.toInt(),40);layoutParams=LinearLayout.LayoutParams(dp(29),dp(29)).apply{rightMargin=dp(12)}};addView(dot);addView(col(Color.WHITE).apply{addView(label(s.second,13f,if(i==current)forest else muted,i==current));addView(label(when{ i==current->"Current status";i<current->"Completed stage";else->"Awaiting update"},9f,muted).apply{setPadding(0,dp(2),0,0)})})});if(i<steps.lastIndex)addView(View(this@PremiumOrdersActivity).apply{setBackgroundColor(if(i<current)leaf else 0xFFE4E9E2.toInt());layoutParams=LinearLayout.LayoutParams(dp(2),dp(13)).apply{leftMargin=dp(13)}})}
  addView(label("This timeline reflects the saved demo status, not live GPS or proof of real dispatch or delivery.",9f,muted).apply{setPadding(0,dp(10),0,0)})
 }
 private fun stat(name:String,value:String)=card{addView(label(name,9f,muted,true).apply{letterSpacing=.08f});addView(label(value,26f,forest,true).apply{setPadding(0,dp(7),0,0)})}
 private fun pill(s:String):View{val key=s.lowercase(Locale.ROOT).replace("_","").replace("-","").replace(" ","");val caption=when(key){"placed"->"Order placed";"confirmed"->"Order confirmed";"preparing"->"Being prepared";"dispatched"->"Out for delivery · demo";"delivered"->"Delivered · demo";"cancelled","canceled"->"Cancelled";else->"Status update"};val g=group(s);val bg=when(g){"delivered"->0xFFE2F0E3.toInt();"cancelled"->0xFFFAE7E5.toInt();else->0xFFEBF2E7.toInt()};val ink=if(g=="cancelled")0xFFA33D3D.toInt() else leaf;return label(caption,9f,ink,true).apply{gravity=Gravity.CENTER;background=shape(bg,35);setPadding(dp(10),dp(7),dp(10),dp(7));maxLines=2}}
 private fun button(caption:String,action:()->Unit)=MaterialButton(this).apply{text=caption;textSize=10f;isAllCaps=false;setTextColor(Color.WHITE);backgroundTintList=android.content.res.ColorStateList.valueOf(leaf);cornerRadius=dp(22);setOnClickListener{action()}}
 private fun card(build:LinearLayout.()->Unit):MaterialCardView{val inside=col(Color.WHITE).apply{setPadding(dp(15),dp(15),dp(15),dp(15));clipChildren=true;clipToPadding=true;build()};return MaterialCardView(this).apply{radius=dp(16).toFloat();cardElevation=dp(2).toFloat();setCardBackgroundColor(Color.WHITE);strokeWidth=dp(1);strokeColor=0xFFE5EAE2.toInt();addView(inside,android.widget.FrameLayout.LayoutParams(-1,-2));layoutParams=LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(11)}}}
 private fun col(color:Int)=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setBackgroundColor(color)}
 private fun label(v:String,size:Float,color:Int,bold:Boolean=false)=TextView(this).apply{text=v;textSize=size;setTextColor(color);typeface=Typeface.create("sans-serif",if(bold)Typeface.BOLD else Typeface.NORMAL);maxWidth=(resources.displayMetrics.widthPixels-dp(84)).coerceAtLeast(dp(140));setHorizontallyScrolling(false);isSingleLine=false;breakStrategy=android.text.Layout.BREAK_STRATEGY_HIGH_QUALITY;hyphenationFrequency=android.text.Layout.HYPHENATION_FREQUENCY_NORMAL;includeFontPadding=false}
 private fun divider()=View(this).apply{setBackgroundColor(0xFFE8ECE6.toInt());layoutParams=LinearLayout.LayoutParams(-1,dp(1)).apply{topMargin=dp(8);bottomMargin=dp(8)}}
 private fun shape(color:Int,radius:Int)=GradientDrawable().apply{setColor(color);cornerRadius=dp(radius).toFloat()}
 private fun money(v:Double)=NumberFormat.getCurrencyInstance(Locale("en","IN")).apply{maximumFractionDigits=2}.format(v)
 private fun date(v:String):String=try{val d=SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss",Locale.US).parse(v.take(19));SimpleDateFormat("dd MMM yyyy · hh:mm a",Locale("en","IN")).format(d?:Date())}catch(e:Exception){v.ifBlank{"Date unavailable"}}
 private fun group(s:String?)=when(s?.lowercase(Locale.ROOT)){"delivered"->"delivered";"cancelled","canceled"->"cancelled";else->"active"}
 private fun summary(a:JSONArray)=(0 until a.length()).mapNotNull{a.optJSONObject(it)}.joinToString("  ·  "){it.optString("product_name","Product")+" × "+it.optInt("quantity",1)}.ifBlank{"Order details"}
 private fun addressString(a:Any):String=if(a is JSONObject)listOf("name","phone","line1","address","line2","city","state","postalCode","pincode").map{a.optString(it)}.filter{it.isNotBlank()&&it!="null"}.distinct().joinToString(", ") else a.toString()
 private fun dp(v:Int)=(v*resources.displayMetrics.density).toInt()
 override fun onDestroy(){super.onDestroy();io.shutdownNow()}
}