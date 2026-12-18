// Stream a PDF in chunks. JPEG payloads stay in JS Blobs, outside the WASM heap.
// Dimensions are in thousandths of a point. Logical page indices start at zero.
static char buf[128*1024];
static int offsets[4096], used, total, count, pages, width, height, rtl;
static void chr(char c){buf[used++]=c;}
static void str(const char *s){while(*s)chr(*s++);}
static void num(int n){if(n>=10)num(n/10);chr('0'+n%10);}
static void pt(int n){num(n/1000);chr('.');chr('0'+n/100%10);chr('0'+n/10%10);chr('0'+n%10);}
static void begin(int id){offsets[id]=total+used;num(id);str(" 0 obj\n<<");}
static void end(void){str(">>\nendobj\n");}
static void ref(int id){num(id);str(" 0 R ");}
static int flush(void){total+=used;int len=used;used=0;return len;}
char *buffer(void){return buf;}
int init(int n,int w,int h,int reverse){
 if(n<1||n>1500)return 0;
 used=total=0;count=n;pages=(n+3)/4*4;width=w;height=h;rtl=reverse;
 str("%PDF-1.6\n%\xe2\xe3\xcf\xd3\n");
 begin(1);str("/Type/Catalog/Pages 2 0 R/ViewerPreferences<</Duplex/DuplexFlipShortEdge/PrintScaling/None>>");end();
 begin(2);str("/Type/Pages/MediaBox[0 0 841.89 595.276]/Count ");num(pages/2);str("/Kids[");
 for(int i=0;i<pages/2;i++)ref(3+count+2*i);
 str("]");end();return flush();
}
int image(int i,int w,int h,int bytes){
 begin(i+3);str("/Type/XObject/Subtype/Image/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Width ");num(w);str("/Height ");num(h);str("/Length ");num(bytes);str(">>\nstream\n");
 total+=bytes;return flush();
}
int closeImage(void){str("\nendstream\nendobj\n");return flush();}
int pageAt(int side,int half){return (side^half^rtl)&1?side:pages-1-side;}
int spread(int s){
 int id=3+count+2*s;
 begin(id);str("/Type/Page/Parent 2 0 R/Contents ");ref(id+1);str("/Resources<</XObject<<");
 for(int j=0;j<2;j++){int p=pageAt(s,j);if(p<count){str(j?"/R ":"/L ");ref(p+3);}}
 str(">>>>");end();
 begin(id+1);str("/Length ");int pos=used;str("    >>\nstream\n");int start=used;
 for(int j=0;j<2;j++)if(pageAt(s,j)<count){
 str("q ");pt(width);str(" 0 0 ");pt(height);chr(' ');pt(j?420945:420945-width);chr(' ');pt((595276-height)/2);str(j?" cm /R Do Q\n":" cm /L Do Q\n");}
 int save=used;used=pos;num(save-start);used=save;str("endstream\nendobj\n");return flush();
}
int finish(void){
 int size=3+count+pages,xref=total;
 str("xref\n0 ");num(size);str("\n0000000000 65535 f \n");
 for(int i=1;i<size;i++){for(int k=1000000000;k;k/=10)chr('0'+offsets[i]/k%10);str(" 00000 n \n");}
 str("trailer\n<< /Size ");num(size);str("/Root 1 0 R >>\nstartxref\n");num(xref);str("\n%%EOF\n");return flush();
}
