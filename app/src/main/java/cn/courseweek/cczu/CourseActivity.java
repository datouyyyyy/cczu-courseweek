package cn.courseweek.cczu;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.nio.charset.*;
import java.util.*;

public final class CourseActivity extends Activity {
    private static final String LOCAL = "https://appassets.androidplatform.net/";
    private static final String SCHOOL_IP = "219.230.159.132";
    private static final int GREEN = Color.rgb(24,76,66), PAPER = Color.rgb(247,247,240);
    private static final int PICK_HTML = 11, PICK_WALLPAPER = 12, MAX_FILE = 4 * 1024 * 1024;
    private static final Set<String> ASSETS = new HashSet<>(Arrays.asList("index.html","style.css","app.js","parser.js","naiwa.png"));
    private final Handler timer = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private WebView home, school;
    private LinearLayout portal;
    private TextView address, status;
    private Button read;
    private boolean visible, active, running, failed;
    private int navigation;
    private String inspector;
    private Wallpaper wallpaper;
    private boolean savingWallpaper;
    private final Runnable poll = new Runnable() {
        public void run() { if (active && visible) { scan(false); timer.postDelayed(this,2400); } }
    };

    private final AppUpdates updates=new AppUpdates(this);
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        wallpaper = new Wallpaper(getApplicationContext());
        getWindow().setStatusBarColor(PAPER);
        getWindow().setNavigationBarColor(PAPER);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        root = new FrameLayout(this); setContentView(root);
        try (InputStream in = getAssets().open("parser.js")) {
            String parser = new String(bytes(in,200000),StandardCharsets.UTF_8);
            inspector = "(function(){try{" +
                "if(document.querySelector('input[type=password]') && !document.querySelector('iframe,frame'))return null;" +
                parser.replace("globalThis.CourseParser =", "const CourseParser =") + "\nreturn CourseParser.inspect(document,true);}catch(e){return null;}})()";
        } catch (IOException e) { throw new IllegalStateException(e); }
        home = new WebView(this);
        configure(home); home.getSettings().setDomStorageEnabled(true);
        home.setWebViewClient(new WebViewClient() {
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {return true;}
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
                String url=q.getUrl().toString();
                String path=url.startsWith(LOCAL)?url.substring(LOCAL.length()):"";
                if (path.matches("wallpaper\\.jpg\\?v=\\d+")) try {
                    return wallpaper.response();
                } catch (IOException ignored) { }
                if (ASSETS.contains(path)) try {
                    String mime=path.equals("naiwa.png")?"image/png":path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":"text/html";
                    return new WebResourceResponse(mime,"utf-8",getAssets().open(path));
                } catch (IOException ignored) { }
                return new WebResourceResponse("text/plain","utf-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
        });
        home.addJavascriptInterface(new LocalActions(),"CourseApp");
        root.addView(home);
        home.loadUrl(LOCAL+"index.html");
    }
    private void configure(WebView v) {
        WebSettings s=v.getSettings();
        s.setJavaScriptEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false); s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    }
    public final class LocalActions {
        @JavascriptInterface public String versionName(){return BuildConfig.VERSION_NAME;}
        @JavascriptInterface public String wallpaperRevision(){return wallpaper.revision();}
        @JavascriptInterface public void pickWallpaper(){
            runOnUiThread(()->{
                if(savingWallpaper)return;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                try {startActivityForResult(intent,PICK_WALLPAPER);}
                catch(ActivityNotFoundException e){toast("手机没有可用的图片选择器");}
            });
        }
        @JavascriptInterface public void clearWallpaper(){
            runOnUiThread(()->{
                if(savingWallpaper){toast("正在处理图片，请稍候");return;}
                wallpaper.clear();
                refreshWallpaper();
            });
        }
        @JavascriptInterface public void checkUpdate(){runOnUiThread(updates::check); }
        @JavascriptInterface public void openSchool(String entry) {
            runOnUiThread(()->{
                String url;
                if ("ip".equals(entry)) url="http://219.230.159.132/View/indexTablejw.aspx#";
                else if ("vpn".equals(entry)) url="https://webvpn.cczu.edu.cn/";
                else if ("sso".equals(entry)) url="https://sso.cczu.edu.cn/sso/login?service=http%3A%2F%2Fywtb.cczu.edu.cn%2Fpc%2FtoIndex.html";
                else if ("resume".equals(entry) && school!=null) url=null;
                else return;
                openPortal(url);
            });
        }
        @JavascriptInterface public void pickFile() {
            runOnUiThread(()->{
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {startActivityForResult(i,PICK_HTML);} catch(ActivityNotFoundException e){toast("手机没有可用的文件选择器");}
            });
        }
    }
    private void openPortal(String url) {
        if(school==null) makePortal();
        home.setVisibility(View.GONE);portal.setVisibility(View.VISIBLE);visible=true;school.onResume();
        fadeIn(portal);
        if(url!=null) school.loadUrl(url);
        timer.removeCallbacks(poll);timer.postDelayed(poll,700);
    }
    private int dp(int v){return Math.round(getResources().getDisplayMetrics().density*v);}
    private TextView label(int size,int color){TextView v=new TextView(this);v.setTextSize(size);v.setTextColor(color);return v;}
    private Button button(String title,Runnable action) {
        Button b=new Button(this,null,android.R.attr.borderlessButtonStyle);
        b.setText(title);b.setTextColor(GREEN);b.setTextSize(14);b.setOnClickListener(v->action.run());return b;
    }
    private void makePortal(){
        portal=new LinearLayout(this);portal.setOrientation(LinearLayout.VERTICAL);portal.setBackgroundColor(PAPER);
        LinearLayout bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(button("关闭",this::showHome));
        address=label(12,GREEN);address.setSingleLine(true);address.setEllipsize(android.text.TextUtils.TruncateAt.MIDDLE);
        bar.addView(address,new LinearLayout.LayoutParams(0,-2,1));bar.addView(button("刷新",()->school.reload()));
        portal.addView(bar);
        school=new WebView(this);configure(school);
        WebSettings s=school.getSettings();s.setDomStorageEnabled(true);s.setUseWideViewPort(true);s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);s.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(school,true);
        school.setWebChromeClient(new WebChromeClient());
        school.setWebViewClient(new WebViewClient(){
            public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest q) {
                if (!q.isForMainFrame()) return !webScheme(q.getUrl());
                if(allowed(q.getUrl())) return false;
                status.setText("该跳转不在常州大学域名内。可返回并改用学校 WebVPN。");return true;
            }
            @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){
                navigation++;failed=false;address.setText(Uri.parse(url).getHost());
                status.setText("打开个人学期课表，页面加载后将自动识别");read.setText("识别当前页");
            }
            @Override public void onPageFinished(WebView v,String url){ if(visible && !failed)scan(false); }
            @Override public void onReceivedError(WebView v,WebResourceRequest q,WebResourceError e) {
                if(q.isForMainFrame()){failed=true;status.setText("未能打开网页。请检查校园网连接，或关闭后选择学校 WebVPN。");}
            }
        });
        portal.addView(school,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout bottom=new LinearLayout(this);bottom.setGravity(Gravity.CENTER_VERTICAL);bottom.setPadding(dp(14),dp(5),dp(6),dp(6));
        status=label(13,GREEN);status.setText("等待课表页面");
        bottom.addView(status,new LinearLayout.LayoutParams(0,-2,1));read=button("识别当前页",()->scan(true));bottom.addView(read);
        portal.addView(bottom);root.addView(portal);
    }
    private boolean webScheme(Uri u) { return "https".equals(u.getScheme()) || "http".equals(u.getScheme()); }
    private boolean allowed(Uri u){
        String host=u.getHost();
        return host!=null && webScheme(u) && u.getUserInfo()==null &&
            (host.equals(SCHOOL_IP)||host.equals("cczu.edu.cn")||host.endsWith(".cczu.edu.cn"));
    }
    private void scan(boolean manual){
        if(!visible || school.getUrl()==null || !allowed(Uri.parse(school.getUrl())) || (!manual && (running||failed)))return;
        int revision=navigation;running=true;
        school.evaluateJavascript(inspector,raw->{
            running=false;
            if(!visible || revision!=navigation)return;
            try {
                JSONObject data=raw==null||raw.length()>1800000?new JSONObject():new JSONObject(raw);
                JSONArray courses=data.optJSONArray("courses"), issues=data.optJSONArray("issues");
                int count=courses==null?0:courses.length();
                if(count>0){
                    status.setText("已识别 "+count+" 个上课安排");read.setText("核对课表");
                    if(manual){
                        data.remove("frames");showHome();
                        home.evaluateJavascript("window.reviewImported("+JSONObject.quote(data.toString())+",true)",null);
                    }
                } else if(manual) {
                    JSONArray frames=data.optJSONArray("frames");
                    if(!chooseFrame(frames)) info("尚未识别到课表",issues!=null && issues.length()>0 ?
                        "表格中有无法识别的周次或节次。例如："+issues.optString(0).substring(0,Math.min(95,issues.optString(0).length())) :
                        "请打开含有星期、节次和上课周次的个人学期课表，再点识别。如果只有当前周，请切换到学期视图。");
                } else {read.setText("识别当前页");status.setText("打开个人学期课表，页面加载后将自动识别");}
            } catch(JSONException e){if(manual) toast("请先完成学校登录并打开个人学期课表");}
        });
    }
    private boolean chooseFrame(JSONArray frames){
        if(frames==null)return false;
        List<String> urls=new ArrayList<>(),labels=new ArrayList<>();
        for(int i=0;i<frames.length();i++){
            String url=frames.optString(i);Uri u=Uri.parse(url);
            if(allowed(u)){urls.add(url);labels.add(u.getHost()+String.valueOf(u.getPath()));}
        }
        if(urls.isEmpty())return false;
        new AlertDialog.Builder(this).setTitle("单独打开内嵌的学校页面").setItems(labels.toArray(new String[0]),(d,n)->school.loadUrl(urls.get(n)))
          .setNegativeButton("取消",null).show();return true;
    }
    private void showHome(){
        visible=false;timer.removeCallbacks(poll);
        if(portal!=null){portal.setVisibility(View.GONE);school.onPause();}
        home.setVisibility(View.VISIBLE);
        fadeIn(home);
    }
    private void fadeIn(View view){
        if (!android.animation.ValueAnimator.areAnimatorsEnabled()) return;
        view.animate().cancel();
        view.setAlpha(.65f);
        view.animate().alpha(1f).setDuration(210).start();
    }
    private void refreshWallpaper(){
        home.evaluateJavascript("window.wallpaperChanged("+JSONObject.quote(wallpaper.revision())+")",null);
    }
    private void info(String title,String message){new AlertDialog.Builder(this).setTitle(title).setMessage(message).setPositiveButton("知道了",null).show();}
    private void toast(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    private static byte[] bytes(InputStream in,int limit)throws IOException{
        ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;
        while((n=in.read(buf))!=-1){if(out.size()+n>limit)throw new IOException("too large");out.write(buf,0,n);}return out.toByteArray();
    }
    @Override protected void onActivityResult(int req,int result,Intent data){
        super.onActivityResult(req,result,data);
        if(req==AppUpdates.PERMISSION){updates.permissionResult();return;}
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        if(req==PICK_WALLPAPER){
            savingWallpaper=true;
            new Thread(()->{
                boolean saved;
                try {wallpaper.save(uri);saved=true;}
                catch(IOException | RuntimeException e){saved=false;}
                final boolean success=saved;
                runOnUiThread(()->{
                    savingWallpaper=false;
                    if(isFinishing()||isDestroyed())return;
                    if(success){refreshWallpaper();toast("背景图片已保存");}
                    else toast("无法读取背景图片，请换一张图片");
                });
            }).start();
            return;
        }
        if(req!=PICK_HTML)return;
        new Thread(()->{
            try(InputStream in=getContentResolver().openInputStream(uri)){
                if(in==null)throw new IOException();
                byte[] b=bytes(in,MAX_FILE);String html;
                try {html=StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(b)).toString();}
                catch(CharacterCodingException e){html=new String(b,Charset.forName("GB18030"));}
                final String value=JSONObject.quote(html);
                runOnUiThread(()->home.evaluateJavascript("window.importHTML("+value+")",null));
            }catch(Exception e){runOnUiThread(()->toast("无法读取文件，请选择 4 MB 以内的课表 HTML 网页"));}
        }).start();
    }
    @Override public void onBackPressed(){
        if(visible){if(school.canGoBack())school.goBack();else showHome();return;}
        home.evaluateJavascript("window.backInApp && window.backInApp()", value->{
            if(!"true".equals(value)) CourseActivity.super.onBackPressed();
        });
    }
    @Override protected void onResume(){super.onResume();active=true;if(visible){school.onResume();timer.removeCallbacks(poll);timer.post(poll);}}
    @Override protected void onPause(){active=false;timer.removeCallbacks(poll);if(visible)school.onPause();super.onPause();}
    @Override protected void onDestroy(){
        timer.removeCallbacksAndMessages(null);root.removeAllViews();home.destroy();
        if(school!=null){portal.removeView(school);school.destroy();}super.onDestroy();
    }
}
