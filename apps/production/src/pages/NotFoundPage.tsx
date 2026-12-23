import { ArrowLeft, Compass, Server } from "lucide-react";
import { useScace } from "@/src/store/useScaceStore";
import { getDefaultRouteForFacility } from "@/src/lib/routing";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/src/components/ui/card";

export function NotFoundPage() {
  const { connection, isAuthenticated, navigate } = useScace();
  const homeRoute = getDefaultRouteForFacility(connection.facilityMode);

  return (
    <div className="min-h-screen bg-workspace flex items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <Compass className="h-4 w-4 text-primary" />
            <span className="font-mono text-[11px] uppercase tracking-wider">Route Not Found</span>
          </div>
          <CardTitle className="text-lg">This screen does not exist</CardTitle>
          <CardDescription>
            The requested route path isn&apos;t registered in Scace Production. Return to your workspace or open API setup.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button onClick={() => navigate(isAuthenticated ? homeRoute : "signin")}>
            <ArrowLeft className="h-3.5 w-3.5" />
            {isAuthenticated ? "Return to Command Center" : "Go to Sign In"}
          </Button>
          <Button variant="outline" onClick={() => navigate("setup")}>
            <Server className="h-3.5 w-3.5" />
            API Setup
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
