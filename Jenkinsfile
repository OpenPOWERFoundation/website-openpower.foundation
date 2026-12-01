pipeline {
  agent { label 'opf1' }
  options {
    // Two merges must not rsync into the live docroot at the same time
    disableConcurrentBuilds()
  }
  environment {
    CHECKOUT_PATH = '/var/www/openpowerfoundation.org/website-openpower.foundation'
    DEPLOY_PATH = '/var/www/openpowerfoundation.org/public'
  }
  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }
    stage('Build check') {
      // Branches and PRs only prove that the site builds. The staging
      // environment keeps the forms from pointing at the real formsender.
      when { not { branch 'master' } }
      steps {
        sh 'make build DEST="$WORKSPACE/build" HUGO_ENV=staging'
      }
    }
    stage('Deploy') {
      when { branch 'master' }
      steps {
        // A failed pull (local changes, another branch checked out) fails the
        // build; it never resets the checkout.
        sh 'git -C "$CHECKOUT_PATH" pull --ff-only origin master'
        // Build into the workspace and only then copy, so a failed build
        // leaves the live site untouched.
        sh 'make -C "$CHECKOUT_PATH" build DEST="$WORKSPACE/build"'
        // An empty or broken build must never reach rsync --delete
        sh 'test -s "$WORKSPACE/build/index.html"'
        sh 'rsync -aH --delete "$WORKSPACE/build/" "$DEPLOY_PATH/"'
      }
    }
  }
  post {
    always {
      script {
        // Build status with a link to the site, for the GitHub PR and commit
        def siteUrl = env.BRANCH_NAME == 'master' ? 'https://openpowerfoundation.org/' : env.BUILD_URL
        githubNotify context: 'Published site URL',
                     description: 'Build completed',
                     status: currentBuild.currentResult == 'SUCCESS' ? 'SUCCESS' : 'FAILURE',
                     targetUrl: siteUrl
      }
    }
    cleanup {
      sh 'rm -rf "$WORKSPACE/build"'
    }
  }
}
