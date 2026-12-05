using GamingMode.Services;
using Playhub.Services;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using System.Net;

int checks=0;void Check(bool b){if(!b)throw new Exception("check "+checks);checks++;}
long now=0;int calls=0;
var pending=new TaskCompletionSource<PlayhubUpdateService.UpdateInfo?>(TaskCreationOptions.RunContinuationsAsynchronously);
var cache=new PlayhubUpdateNotice(()=>{calls++;return pending.Task;},()=>now);
var first=cache.Read();var second=cache.Read();Check(ReferenceEquals(first,second)&&calls==1);
now=3600000;Check(ReferenceEquals(first,cache.Read())&&calls==1);
var info=new PlayhubUpdateService.UpdateInfo(true,"2.8.0","2.7.0",null,null,"https://example.invalid",null,0,null);
pending.SetResult(info);Check(await first==info);Check(await cache.Read()==info&&calls==2);
now+=1799999;Check(await cache.Read()==info&&calls==2);
now++;Check(await cache.Read()==info&&calls==3);
now=-1;Check(await cache.Read()==info&&calls==3);
// 3.4.6: Check again (Force) always asks GitHub again, at most every 15 s; the Dashboard's Refresh after 5 minutes;
// Peek shows the previous answer while a newer check runs.
{
 long t=0;int asks=0;var gate=new TaskCompletionSource<PlayhubUpdateService.UpdateInfo?>(TaskCreationOptions.RunContinuationsAsynchronously);gate.SetResult(info);
 var forced=new PlayhubUpdateNotice(()=>{asks++;return gate.Task;},()=>t);
 Check(await forced.Read()==info&&asks==1);
 t=1000;Check(forced.Force());Check(await forced.Read()==info&&asks==2);
 t=5000;Check(!forced.Force()&&await forced.Read()==info&&asks==2);
 t=16000;Check(forced.Force()&&await forced.Read()==info&&asks==3);
 t+=PlayhubUpdateNotice.DashboardFreshMs-1;forced.Refresh(PlayhubUpdateNotice.DashboardFreshMs);Check(await forced.Read()==info&&asks==3);
 t+=1;forced.Refresh(PlayhubUpdateNotice.DashboardFreshMs);Check(await forced.Read()==info&&asks==4);
 var slow=new TaskCompletionSource<PlayhubUpdateService.UpdateInfo?>(TaskCreationOptions.RunContinuationsAsynchronously);int round=0;
 var peeking=new PlayhubUpdateNotice(()=>{round++;return round==1?gate.Task:slow.Task;},()=>t);
 Check(await peeking.Read()==info);t+=20000;Check(peeking.Force());var during=peeking.Peek();Check(during.Known&&during.Info==info&&round==2);
 Check(!peeking.Force());slow.SetResult(null);Check(await peeking.Read() is null);
 Check(PlayhubUpdateNotice.ForcedMinimumMs==15000&&PlayhubUpdateNotice.BackgroundEveryMs<=30*60*1000&&PlayhubUpdateNotice.DashboardFreshMs==5*60*1000);
}
int failed=0;var offline=new PlayhubUpdateNotice(()=>{failed++;throw new IOException();},()=>0);
Check(await offline.Read() is null);Check(await offline.Read() is null&&failed==1);
string folder=Path.Combine(Path.GetTempPath(),"Playhub-UpdateNotice-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(folder);
try {
 var auth=new XboxShellBroker(folder,()=>false,()=>throw new Exception("must not start shell"),()=>0);
 var builder=WebApplication.CreateBuilder();await using var app=builder.Build();PlayhubUpdateNotice.Map(app,auth);
 var endpoint=((IEndpointRouteBuilder)app).DataSources.SelectMany(s=>s.Endpoints).OfType<RouteEndpoint>().Single(e=>e.RoutePattern.RawText=="/playhub/update");
 var ctx=new DefaultHttpContext();ctx.RequestServices=app.Services;ctx.Connection.RemoteIpAddress=IPAddress.Loopback;
 await endpoint.RequestDelegate!(ctx);Check(ctx.Response.StatusCode==401);
 ctx=new DefaultHttpContext();ctx.RequestServices=app.Services;ctx.Connection.RemoteIpAddress=IPAddress.Parse("192.0.2.1");
 ctx.Request.Headers["X-Playhub-Shell-Token"]=File.ReadAllText(Path.Combine(folder,"xbox-shell-token"));
 await endpoint.RequestDelegate!(ctx);Check(ctx.Response.StatusCode==401);
}finally{Directory.Delete(folder,true);}
Console.WriteLine(checks+" actual update notice cache/auth checks PASS; no network, OS or Steam calls");
