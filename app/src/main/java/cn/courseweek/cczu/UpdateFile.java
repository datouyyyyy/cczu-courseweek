package cn.courseweek.cczu;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;
import java.util.*;

public final class UpdateFile extends ContentProvider {
    static final Uri URI = Uri.parse("content://cn.courseweek.cczu.update/release.apk");
    static File archive(Context c){return new File(c.getCacheDir(),"verified-release.apk");}
    public boolean onCreate(){return true;}
    private void check(Uri uri){if(!URI.equals(uri))throw new IllegalArgumentException("Unknown file");}
    public String getType(Uri uri){check(uri);return "application/vnd.android.package-archive";}
    public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        check(uri);if(!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(archive(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    public Cursor query(Uri uri,String[] projection,String selection,String[] args,String sort){
        check(uri);
        String[] cols=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor c=new MatrixCursor(cols);MatrixCursor.RowBuilder row=c.newRow();
        for(String col:cols)row.add(OpenableColumns.DISPLAY_NAME.equals(col)?"CourseWeek.apk":OpenableColumns.SIZE.equals(col)?archive(getContext()).length():null);
        return c;
    }
    public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
    public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
    public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
}
