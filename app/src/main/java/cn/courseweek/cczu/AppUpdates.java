package cn.courseweek.cczu;

import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.provider.Settings;
import org.json.JSONObject;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.net.ssl.HttpsURLConnection;

final class AppUpdates {
    private static final String ORIGIN="https://courseweek-updates.stoutaisle256.chatgpt.site";
    static final int PERMISSION=312;
    private static final int MAX_APK_SIZE=64*1024*1024;
    private final Activity context;
    private boolean busy;
    AppUpdates(Activity context){this.context=context;}
    private boolean alive(){return !context.isFinishing() && !context.isDestroyed();}
    private AlertDialog.Builder dialog(){return new AlertDialog.Builder(context);}
    private void note(String message){if(alive())dialog().setTitle("检查更新").setMessage(message).setPositiveButton("知道了",null).show();}
    private HttpsURLConnection connect(String path)throws IOException{
        HttpsURLConnection c=(HttpsURLConnection)new URL(ORIGIN+"/"+path).openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(25000);c.setUseCaches(false);
        c.setRequestProperty("Cache-Control","no-cache");
        try{if(c.getResponseCode()!=200)throw new IOException();return c;}catch(IOException e){c.disconnect();throw e;}
    }
    private PackageInfo installed()throws PackageManager.NameNotFoundException{
        return context.getPackageManager().getPackageInfo(context.getPackageName(),PackageManager.GET_SIGNATURES);
    }
    private void run(String title,Job job){
        if(busy || !alive())return;
        ProgressDialog progress=new ProgressDialog(context);progress.setMessage(title);progress.setCancelable(false);progress.show();busy=true;
        new Thread(()->{
            Runnable done;
            try{done=job.work();}
            catch(UpdateException e){done=()->note(e.getMessage());}
            catch(Exception e){done=()->note("更新服务暂时不可用，请检查网络后重试。");}
            final Runnable finish=done;
            context.runOnUiThread(()->{busy=false;if(alive()){progress.dismiss();finish.run();}});
        }).start();
    }
    interface Job{Runnable work()throws Exception;}
    private static final class UpdateException extends IOException {
        UpdateException(String message){super(message);}
    }
    void check(){
        run("正在检查新版本…",()->{
            HttpsURLConnection c=connect("latest.json");
            ByteArrayOutputStream buf=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){
                byte[] b=new byte[2048];int n;while((n=in.read(b))!=-1){if(buf.size()+n>16384)throw new IOException();buf.write(b,0,n);}
            }finally{c.disconnect();}
            JSONObject release=new JSONObject(buf.toString("UTF-8"));
            String name=release.getString("versionName"),sha=release.getString("sha256");int code=release.getInt("versionCode"),size=release.getInt("size");
            if(code<=0 || !sha.matches("[a-fA-F0-9]{64}") || size<=0 || size>MAX_APK_SIZE ||
                    !context.getPackageName().equals(release.getString("packageName"))){
                throw new UpdateException("服务器返回的版本清单无效，请稍后重试。");
            }
            PackageInfo own=installed();
            if(code<=own.versionCode)return ()->note("当前版本 "+own.versionName+" 已是最新版本。");
            return ()->dialog().setTitle("发现新版 "+name).setMessage(release.optString("notes","可下载安装更新。"))
              .setNegativeButton("稍后",null).setPositiveButton("下载并安装",(d,w)->download(code,size,sha)).show();
        });
    }
    private void download(int code,int size,String expected){
        run("正在下载并校验安装包…",()->{
            File tmp=File.createTempFile("courseweek-",".part",context.getCacheDir());
            try {
                HttpsURLConnection c=connect("courseweek-"+code+".apk");MessageDigest digest=MessageDigest.getInstance("SHA-256");int total=0;
                try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(tmp)){
                    byte[] b=new byte[16384];int n;
                    while((n=in.read(b))!=-1){
                        total+=n;
                        if(total>size)throw new UpdateException("安装包大小与版本清单不符，请稍后重试。");
                        digest.update(b,0,n);out.write(b,0,n);
                    }
                }finally{c.disconnect();}
                StringBuilder hex=new StringBuilder();for(byte v:digest.digest())hex.append(String.format(java.util.Locale.ROOT,"%02x",v&255));
                if(total!=size || !expected.equalsIgnoreCase(hex.toString()) || verify(tmp)!=code){
                    throw new UpdateException("安装包校验失败，请稍后重新下载。");
                }
                if(!tmp.renameTo(UpdateFile.archive(context)))throw new UpdateException("暂时无法保存安装包，请检查可用空间。");
            }finally{tmp.delete();}
            return this::install;
        });
    }
    private int verify(File file)throws Exception{
        PackageInfo next=context.getPackageManager().getPackageArchiveInfo(file.getPath(),PackageManager.GET_SIGNATURES),own=installed();
        if(next==null || !own.packageName.equals(next.packageName) || next.versionCode<=own.versionCode ||
           own.signatures==null || own.signatures.length==0 || !Arrays.equals(own.signatures,next.signatures)){
            throw new UpdateException("安装包与当前应用的签名、包名或版本不匹配。");
        }
        return next.versionCode;
    }
    void install(){
        try{
            verify(UpdateFile.archive(context));
            if(!context.getPackageManager().canRequestPackageInstalls()){
                dialog().setTitle("允许cczu-courseweek 安装更新").setMessage("在系统设置中允许此来源，返回后继续安装。")
                  .setNegativeButton("取消",null).setPositiveButton("去设置",(d,w)->{
                      try{context.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+context.getPackageName())),PERMISSION);}
                      catch(ActivityNotFoundException e){note("请在系统设置中允许cczu-courseweek 安装应用，再重试。");}
                  }).show();return;
            }
            Intent intent=new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateFile.URI,"application/vnd.android.package-archive");
            intent.setClipData(ClipData.newRawUri("CourseWeek",UpdateFile.URI));
            context.startActivity(intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        }catch(UpdateException e){note(e.getMessage());}
        catch(Exception e){note("无法打开系统安装界面，请重新检查更新。");}
    }
    void permissionResult(){if(context.getPackageManager().canRequestPackageInstalls())install();else note("安装权限未开启，本次更新已取消。");}
}
